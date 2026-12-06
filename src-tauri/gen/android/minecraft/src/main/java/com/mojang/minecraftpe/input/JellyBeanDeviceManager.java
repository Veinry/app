package com.mojang.minecraftpe.input;

import android.content.Context;
import android.hardware.input.InputManager;

@SuppressWarnings("JavaJniMissingFunction")
public class JellyBeanDeviceManager extends InputDeviceManager implements InputManager.InputDeviceListener {
    private final InputManager inputManager;

    JellyBeanDeviceManager(Context context) {
        this.inputManager = (InputManager) context.getSystemService(Context.INPUT_SERVICE);
    }

    native void onInputDeviceAddedNative(int deviceId);

    native void onInputDeviceChangedNative(int deviceId);

    native void onInputDeviceRemovedNative(int deviceId);

    native void setControllerDetailsNative(int deviceId, boolean isCrete, boolean supportsAnalogTriggers);

    native void setDoubleTriggersSupportedNative(boolean supported);

    native void setFoundDualsenseControllerNative(boolean found);

    native void setFoundPlaystationControllerNative(boolean found);

    native void setFoundXboxControllerNative(boolean found);

    @Override
    public void register() {
        int[] deviceIds = inputManager.getInputDeviceIds();
        inputManager.registerInputDeviceListener(this, null);
        setDoubleTriggersSupportedNative(InputCharacteristics.allControllersHaveDoubleTriggers());
        for (int id : deviceIds) {
            setControllerDetailsNative(
                id,
                InputCharacteristics.isCreteController(id),
                InputCharacteristics.supportsAnalogTriggers(id)
            );
        }
        checkForXboxAndPlaystationController();
    }

    @Override
    public void unregister() {
        inputManager.unregisterInputDeviceListener(this);
    }

    public void checkForXboxAndPlaystationController() {
        int[] deviceIds = inputManager.getInputDeviceIds();
        boolean foundXbox = false;
        boolean foundPs = false;
        boolean foundDualsense = false;
        for (int id : deviceIds) {
            foundXbox |= InputCharacteristics.isXboxController(id);
            foundPs |= InputCharacteristics.isPlaystationController(id);
            foundDualsense |= InputCharacteristics.isDualsenseController(id);
            if (foundXbox && foundPs) {
                break;
            }
        }
        setFoundXboxControllerNative(foundXbox);
        setFoundPlaystationControllerNative(foundPs);
        setFoundDualsenseControllerNative(foundDualsense);
    }

    @Override
    public void onInputDeviceAdded(int deviceId) {
        onInputDeviceAddedNative(deviceId);
        setDoubleTriggersSupportedNative(InputCharacteristics.allControllersHaveDoubleTriggers());
        setControllerDetailsNative(
            deviceId,
            InputCharacteristics.isCreteController(deviceId),
            InputCharacteristics.supportsAnalogTriggers(deviceId)
        );
        if (InputCharacteristics.isXboxController(deviceId)) {
            setFoundXboxControllerNative(true);
        } else if (InputCharacteristics.isPlaystationController(deviceId)) {
            setFoundPlaystationControllerNative(true);
            if (InputCharacteristics.isDualsenseController(deviceId)) {
                setFoundDualsenseControllerNative(true);
            }
        }
    }

    @Override
    public void onInputDeviceChanged(int deviceId) {
        onInputDeviceChangedNative(deviceId);
        setDoubleTriggersSupportedNative(InputCharacteristics.allControllersHaveDoubleTriggers());
        setControllerDetailsNative(
            deviceId,
            InputCharacteristics.isCreteController(deviceId),
            InputCharacteristics.supportsAnalogTriggers(deviceId)
        );
        checkForXboxAndPlaystationController();
    }

    @Override
    public void onInputDeviceRemoved(int deviceId) {
        onInputDeviceRemovedNative(deviceId);
        setDoubleTriggersSupportedNative(InputCharacteristics.allControllersHaveDoubleTriggers());
        setControllerDetailsNative(
            deviceId,
            InputCharacteristics.isCreteController(deviceId),
            InputCharacteristics.supportsAnalogTriggers(deviceId)
        );
        checkForXboxAndPlaystationController();
    }
}
