package com.mojang.minecraftpe.input;

import android.content.Context;

public abstract class InputDeviceManager {
    public static InputDeviceManager create(Context context) {
        return new JellyBeanDeviceManager(context);
    }

    public abstract void register();

    public abstract void unregister();
}
