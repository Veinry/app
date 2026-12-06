package com.microsoft.xal.androidjava;

import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;
import androidx.lifecycle.ProcessLifecycleOwner;

import com.microsoft.xal.logging.XalLogger;

public class PresenceManager implements DefaultLifecycleObserver {

    private static boolean isAttached;
    private static volatile boolean leviKeepRunningInBackground = false;
    private final XalLogger m_logger = new XalLogger("PresenceManager");
    private boolean m_paused = false;

    private static native void pausePresence();

    private static native void resumePresence();

    public static void setLeviKeepRunningInBackground(boolean enabled) {
        leviKeepRunningInBackground = enabled;
    }

    static void attach() {
        if (isAttached) {
            return;
        }
        isAttached = true;
        Runnable register = () -> {
            LifecycleOwner owner = ProcessLifecycleOwner.get();
            PresenceManager observer = new PresenceManager();
            observer.m_logger.Information("Attaching PresenceManager; lifecycleState=" + owner.getLifecycle().getCurrentState());
            owner.getLifecycle().addObserver(observer);
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            register.run();
        } else {
            new Handler(Looper.getMainLooper()).post(register);
        }
    }

    @Override
    public synchronized void onResume(@NonNull LifecycleOwner owner) {
        if (m_paused) {
            try {
                m_logger.Important("Resuming presence on paused app resume");
                resumePresence();
                m_paused = false;
            } catch (UnsatisfiedLinkError e) {
                m_logger.Error("Failed to resume presence: " + e.toString());
            }
        } else {
            m_logger.Important("Ignoring resume, not currently paused");
        }
    }

    @Override
    public synchronized void onPause(@NonNull LifecycleOwner owner) {
        if (leviKeepRunningInBackground) {
            m_logger.Information("Ignoring presence pause while background mode is active");
            return;
        }
        if (m_paused) {
            m_logger.Important("Ignoring pause, already paused");
        } else {
            try {
                m_logger.Important("Pausing presence on app pause");
                pausePresence();
                m_paused = true;
            } catch (UnsatisfiedLinkError e) {
                m_logger.Error("Failed to pause presence: " + e.toString());
            }
        }
    }
}
