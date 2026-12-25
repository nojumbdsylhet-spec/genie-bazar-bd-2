package com.geniebazar.app.adhan;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;

/**
 * Receives scheduled prayer alarms, prevents stale (>10m) or duplicate playback,
 * wakes the CPU briefly, starts the foreground AdhanPlaybackService, and reschedules
 * upcoming alarms for the next day.
 */
public class AdhanAlarmReceiver extends BroadcastReceiver {
    private static final String TAG = "GenieBazarAdhan";
    private static final long MAX_STALE_MS = 10L * 60L * 1000L; // 10 minutes

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !AdhanScheduler.ACTION_PLAY_ADHAN.equals(intent.getAction())) {
            return;
        }

        Context app = context.getApplicationContext();
        boolean isTest = intent.getBooleanExtra(AdhanScheduler.EXTRA_IS_TEST, false);

        if (!isTest && !AdhanPreferences.isEnabled(app)) {
            Log.i(TAG, "Automatic Adhan is OFF — ignoring alarm.");
            return;
        }

        long now = System.currentTimeMillis();
        long triggerMs = intent.getLongExtra(AdhanScheduler.EXTRA_TRIGGER_MS, now);
        String dedupKey = intent.getStringExtra(AdhanScheduler.EXTRA_DEDUP_KEY);

        // Immediately schedule tomorrow's occurrence for this prayer
        if (!isTest) {
            AdhanScheduler.rescheduleAll(app);
        }

        // Skip stale missed alarms (e.g., phone turned on hours later or time jumped forward)
        if (!isTest && Math.abs(now - triggerMs) > MAX_STALE_MS) {
            Log.i(TAG, "Skipping stale/missed prayer alarm: " + dedupKey);
            return;
        }

        // Prevent duplicate playback for the same date+waqt+time
        if (!isTest && dedupKey != null && !dedupKey.isEmpty()) {
            String lastKey = AdhanPreferences.getLastPlayedKey(app);
            if (dedupKey.equals(lastKey)) {
                Log.i(TAG, "Duplicate Adhan alarm suppressed: " + dedupKey);
                return;
            }
            AdhanPreferences.setLastPlayedKey(app, dedupKey);
        }

        // Brief wake lock so foreground service startup completes even with screen locked
        PowerManager pm = (PowerManager) app.getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            try {
                PowerManager.WakeLock wl = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "GenieBazar:AdhanReceiverWake"
                );
                wl.setReferenceCounted(false);
                wl.acquire(15_000L);
            } catch (Throwable ignored) {
            }
        }

        Intent serviceIntent = new Intent(app, AdhanPlaybackService.class);
        serviceIntent.setAction(AdhanPlaybackService.ACTION_START);
        serviceIntent.putExtra(AdhanScheduler.EXTRA_WAQT_ID, intent.getStringExtra(AdhanScheduler.EXTRA_WAQT_ID));
        serviceIntent.putExtra(AdhanScheduler.EXTRA_WAQT_NAME_BN, intent.getStringExtra(AdhanScheduler.EXTRA_WAQT_NAME_BN));
        serviceIntent.putExtra(AdhanScheduler.EXTRA_WAQT_NAME_EN, intent.getStringExtra(AdhanScheduler.EXTRA_WAQT_NAME_EN));
        serviceIntent.putExtra(AdhanScheduler.EXTRA_TIME_12, intent.getStringExtra(AdhanScheduler.EXTRA_TIME_12));
        serviceIntent.putExtra(AdhanScheduler.EXTRA_LOCATION, intent.getStringExtra(AdhanScheduler.EXTRA_LOCATION));
        serviceIntent.putExtra(AdhanScheduler.EXTRA_IS_TEST, isTest);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                app.startForegroundService(serviceIntent);
            } else {
                app.startService(serviceIntent);
            }
        } catch (Throwable t) {
            Log.e(TAG, "Unable to start AdhanPlaybackService (OS restriction?)", t);
        }
    }
}
