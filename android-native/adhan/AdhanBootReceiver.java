package com.geniebazar.app.adhan;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Reschedules upcoming Adhan alarms after device reboot, app update,
 * clock/timezone change, or exact-alarm permission change.
 */
public class AdhanBootReceiver extends BroadcastReceiver {
    private static final String TAG = "GenieBazarAdhan";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();

        boolean shouldReschedule =
                Intent.ACTION_BOOT_COMPLETED.equals(action)
                        || Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)
                        || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                        || Intent.ACTION_TIME_CHANGED.equals(action)
                        || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                        || AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action);

        if (!shouldReschedule) return;

        Log.i(TAG, "System event received (" + action + ") — syncing Adhan alarms.");
        AdhanScheduler.ensureScheduledFromPrefs(context.getApplicationContext());
    }
}
