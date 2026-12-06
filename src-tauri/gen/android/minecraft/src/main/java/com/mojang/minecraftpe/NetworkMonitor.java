package com.mojang.minecraftpe;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Build;

import androidx.annotation.NonNull;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;

@SuppressWarnings("JavaJniMissingFunction")
public class NetworkMonitor {
    public static final int NETWORK_CATEGORY_ETHERNET = 0;
    public static final int NETWORK_CATEGORY_WIFI = 1;
    public static final int NETWORK_CATEGORY_OTHER = 2;

    public final HashMap<Integer, HashSet<Network>> mAvailableNetworksPerCategory = new HashMap<>();
    public final Context mContext;
    private final List<ConnectivityManager.NetworkCallback> mCallbacks = new ArrayList<>();

    public NetworkMonitor(Context context) {
        this.mContext = context;
        mAvailableNetworksPerCategory.put(NETWORK_CATEGORY_ETHERNET, new HashSet<>());
        mAvailableNetworksPerCategory.put(NETWORK_CATEGORY_WIFI, new HashSet<>());
        mAvailableNetworksPerCategory.put(NETWORK_CATEGORY_OTHER, new HashSet<>());

        _addNetworkCallbacksForTransport(NetworkCapabilities.TRANSPORT_ETHERNET, NETWORK_CATEGORY_ETHERNET);
        _addNetworkCallbacksForTransport(NetworkCapabilities.TRANSPORT_WIFI, NETWORK_CATEGORY_WIFI);
        _addNetworkCallbacksForTransport(NetworkCapabilities.TRANSPORT_CELLULAR, NETWORK_CATEGORY_OTHER);
        _addNetworkCallbacksForTransport(NetworkCapabilities.TRANSPORT_BLUETOOTH, NETWORK_CATEGORY_OTHER);
        if (Build.VERSION.SDK_INT >= 31) {
            _addNetworkCallbacksForTransport(NetworkCapabilities.TRANSPORT_USB, NETWORK_CATEGORY_OTHER);
        }
    }

    private void _addNetworkCallbacksForTransport(int transportType, int networkCategory) {
        ConnectivityManager connMan = (ConnectivityManager) mContext.getSystemService(Context.CONNECTIVITY_SERVICE);
        if (connMan == null) {
            return;
        }
        NetworkRequest request = _createNetworkRequestForTransport(transportType);
        ConnectivityManager.NetworkCallback callback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(@NonNull Network network) {
                synchronized (mAvailableNetworksPerCategory) {
                    HashSet<Network> set = mAvailableNetworksPerCategory.get(networkCategory);
                    if (set != null) {
                        set.add(network);
                    }
                    _updateStatus();
                }
            }

            @Override
            public void onLost(@NonNull Network network) {
                synchronized (mAvailableNetworksPerCategory) {
                    HashSet<Network> set = mAvailableNetworksPerCategory.get(networkCategory);
                    if (set != null) {
                        set.remove(network);
                    }
                    _updateStatus();
                }
            }
        };
        connMan.registerNetworkCallback(request, callback);
        mCallbacks.add(callback);
    }

    private NetworkRequest _createNetworkRequestForTransport(int transportType) {
        NetworkRequest.Builder builder = new NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        if (Build.VERSION.SDK_INT >= 23) {
            builder.addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        }
        builder.addTransportType(transportType);
        return builder.build();
    }

    private void _updateStatus() {
        HashSet<Network> eth = mAvailableNetworksPerCategory.get(NETWORK_CATEGORY_ETHERNET);
        HashSet<Network> wifi = mAvailableNetworksPerCategory.get(NETWORK_CATEGORY_WIFI);
        HashSet<Network> other = mAvailableNetworksPerCategory.get(NETWORK_CATEGORY_OTHER);
        boolean hasEth = eth != null && !eth.isEmpty();
        boolean hasWifi = wifi != null && !wifi.isEmpty();
        boolean hasOther = other != null && !other.isEmpty();
        nativeUpdateNetworkStatus(hasEth, hasWifi, hasOther);
    }

    public void finish() {
        ConnectivityManager connMan = (ConnectivityManager) mContext.getSystemService(Context.CONNECTIVITY_SERVICE);
        if (connMan != null) {
            for (ConnectivityManager.NetworkCallback callback : mCallbacks) {
                try {
                    connMan.unregisterNetworkCallback(callback);
                } catch (Exception ignored) {
                }
            }
        }
        mCallbacks.clear();
    }

    private native void nativeUpdateNetworkStatus(boolean ethernet, boolean wifi, boolean other);
}
