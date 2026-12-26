package com.geniebazar.app.adhan;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Capacitor 9 bridge exposing native Android Automatic Adhan scheduling,
 * foreground playback, volume, and permission controls to PrayerTimesView.tsx.
 */
@CapacitorPlugin(
        name = "AdhanPlugin",
        permissions = {
                @Permission(
                        alias = "notifications",
                        strings = { Manifest.permission.POST_NOTIFICATIONS }
                )
        }
)
public class AdhanPlugin extends Plugin {

    private JSObject buildPermissionObject(Context context) {
        JSObject perms = new JSObject();
        boolean notificationsGranted;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationsGranted = getPermissionState("notifications") == PermissionState.GRANTED
                    && NotificationManagerCompat.from(context).areNotificationsEnabled();
        } else {
            notificationsGranted = NotificationManagerCompat.from(context).areNotificationsEnabled();
        }

        boolean exactAlarmsGranted = AdhanScheduler.canScheduleExactAlarms(context);

        boolean batteryOptimizedIgnored = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            batteryOptimizedIgnored = pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        }

        perms.put("notifications", notificationsGranted);
        perms.put("exactAlarms", exactAlarmsGranted);
        perms.put("batteryOptimizationIgnored", batteryOptimizedIgnored);
        perms.put("sdkInt", Build.VERSION.SDK_INT);
        return perms;
    }

    private JSObject buildStateObject(Context context) {
        JSObject res = new JSObject();
        res.put("enabled", AdhanPreferences.isEnabled(context));
        res.put("volume", AdhanPreferences.getVolume(context));
        res.put("playing", AdhanPlaybackService.isPlaying());
        res.put("playingLabel", AdhanPlaybackService.getCurrentLabel());
        res.put("nextSummary", AdhanPreferences.getNextSummary(context));
        res.put("lastScheduledAt", AdhanPreferences.getLastScheduledAt(context));
        res.put("locationLabel", AdhanPreferences.getLocationLabel(context));
        res.put("school", AdhanPreferences.getSchool(context));
        res.put("permissions", buildPermissionObject(context));
        return res;
    }

    private void openAppDetailsInternal(Context ctx) {
        Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        details.setData(Uri.parse("package:" + ctx.getPackageName()));
        details.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(details);
    }

    @PluginMethod
    public void getState(PluginCall call) {
        Context ctx = getContext();
        // Automatically refresh alarm schedules when user returns with Automatic Adhan ON
        if (AdhanPreferences.isEnabled(ctx)) {
            AdhanScheduler.ensureScheduledFromPrefs(ctx);
        }
        call.resolve(buildStateObject(ctx));
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        Context ctx = getContext();
        Boolean enabled = call.getBoolean("enabled", true);
        boolean isEnabled = enabled == null || enabled;
        AdhanPreferences.setEnabled(ctx, isEnabled);
        if (isEnabled) {
            AdhanScheduler.rescheduleAll(ctx);
        } else {
            AdhanScheduler.cancelAll(ctx);
            Intent stopIntent = new Intent(ctx, AdhanPlaybackService.class);
            stopIntent.setAction(AdhanPlaybackService.ACTION_STOP);
            try {
                ctx.stopService(stopIntent);
            } catch (Throwable ignored) {
            }
        }
        call.resolve(buildStateObject(ctx));
    }

    @PluginMethod
    public void setVolume(PluginCall call) {
        Context ctx = getContext();
        Double raw = call.getDouble("volume", 0.9);
        float vol = raw == null ? 0.9f : raw.floatValue();
        AdhanPreferences.setVolume(ctx, vol);

        if (AdhanPlaybackService.isPlaying()) {
            Intent updateIntent = new Intent(ctx, AdhanPlaybackService.class);
            updateIntent.setAction(AdhanPlaybackService.ACTION_UPDATE_VOLUME);
            try {
                ctx.startService(updateIntent);
            } catch (Throwable ignored) {
            }
        }

        call.resolve(buildStateObject(ctx));
    }

    @PluginMethod
    public void updateSchedule(PluginCall call) {
        Context ctx = getContext();
        Double lat = call.getDouble("lat", AdhanPreferences.getLatitude(ctx));
        Double lng = call.getDouble("lng", AdhanPreferences.getLongitude(ctx));
        String label = call.getString("locationLabel", AdhanPreferences.getLocationLabel(ctx));
        String school = call.getString("school", AdhanPreferences.getSchool(ctx));

        AdhanPreferences.saveLocation(
                ctx,
                lat == null ? AdhanPreferences.DEFAULT_LAT : lat,
                lng == null ? AdhanPreferences.DEFAULT_LNG : lng,
                label,
                school
        );

        JSObject data = call.getData();
        if (data != null && data.has("enabled") && !data.isNull("enabled")) {
            Boolean enabled = call.getBoolean("enabled", true);
            AdhanPreferences.setEnabled(ctx, enabled == null || enabled);
        }
        if (data != null && data.has("volume") && !data.isNull("volume")) {
            Double vol = call.getDouble("volume", Double.valueOf((double) AdhanPreferences.getVolume(ctx)));
            if (vol != null) {
                AdhanPreferences.setVolume(ctx, vol.floatValue());
            }
        }

        AdhanScheduler.ensureScheduledFromPrefs(ctx);
        call.resolve(buildStateObject(ctx));
    }

    @PluginMethod
    public void testAdhan(PluginCall call) {
        Context ctx = getContext();
        String nameBn = call.getString("nameBn", "টেস্ট আজান");
        String nameEn = call.getString("nameEn", "Test Adhan");
        String time12 = call.getString("time12", "");
        String location = call.getString("locationLabel", AdhanPreferences.getLocationLabel(ctx));

        Intent serviceIntent = new Intent(ctx, AdhanPlaybackService.class);
        serviceIntent.setAction(AdhanPlaybackService.ACTION_START);
        serviceIntent.putExtra(AdhanScheduler.EXTRA_WAQT_NAME_BN, nameBn);
        serviceIntent.putExtra(AdhanScheduler.EXTRA_WAQT_NAME_EN, nameEn);
        serviceIntent.putExtra(AdhanScheduler.EXTRA_TIME_12, time12);
        serviceIntent.putExtra(AdhanScheduler.EXTRA_LOCATION, location);
        serviceIntent.putExtra(AdhanScheduler.EXTRA_IS_TEST, true);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(serviceIntent);
            } else {
                ctx.startService(serviceIntent);
            }
        } catch (Throwable t) {
            call.reject("Could not start Adhan playback: " + t.getMessage());
            return;
        }

        call.resolve(buildStateObject(ctx));
    }

    @PluginMethod
    public void stopAdhan(PluginCall call) {
        Context ctx = getContext();
        Intent stopIntent = new Intent(ctx, AdhanPlaybackService.class);
        stopIntent.setAction(AdhanPlaybackService.ACTION_STOP);
        try {
            ctx.startService(stopIntent);
        } catch (Throwable ignored) {
            try {
                ctx.stopService(stopIntent);
            } catch (Throwable ignored2) {
            }
        }
        call.resolve(buildStateObject(ctx));
    }

    @PluginMethod
    public void getPermissions(PluginCall call) {
        Context ctx = getContext();
        if (AdhanPreferences.isEnabled(ctx)) {
            AdhanScheduler.ensureScheduledFromPrefs(ctx);
        }
        call.resolve(buildPermissionObject(ctx));
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (getPermissionState("notifications") != PermissionState.GRANTED) {
                requestPermissionForAlias("notifications", call, "notificationsCallback");
                return;
            }
        }
        call.resolve(buildPermissionObject(getContext()));
    }

    @PermissionCallback
    private void notificationsCallback(PluginCall call) {
        Context ctx = getContext();
        if (AdhanPreferences.isEnabled(ctx)) {
            AdhanScheduler.ensureScheduledFromPrefs(ctx);
        }
        call.resolve(buildPermissionObject(ctx));
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } else {
                openAppDetailsInternal(ctx);
            }
            call.resolve();
        } catch (Throwable t) {
            try {
                openAppDetailsInternal(ctx);
                call.resolve();
            } catch (Throwable t2) {
                call.reject("Unable to open exact alarm settings: " + t2.getMessage());
            }
        }
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } else {
                openAppDetailsInternal(ctx);
            }
            call.resolve();
        } catch (Throwable t) {
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
                call.resolve();
            } catch (Throwable t2) {
                try {
                    openAppDetailsInternal(ctx);
                    call.resolve();
                } catch (Throwable t3) {
                    call.reject("Unable to open battery settings: " + t3.getMessage());
                }
            }
        }
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } else {
                openAppDetailsInternal(ctx);
            }
            call.resolve();
        } catch (Throwable t) {
            try {
                openAppDetailsInternal(ctx);
                call.resolve();
            } catch (Throwable t2) {
                call.reject("Unable to open notification settings: " + t2.getMessage());
            }
        }
    }

    @PluginMethod
    public void openAppDetailsSettings(PluginCall call) {
        try {
            openAppDetailsInternal(getContext());
            call.resolve();
        } catch (Throwable t) {
            call.reject("Unable to open app settings: " + t.getMessage());
        }
    }
}
