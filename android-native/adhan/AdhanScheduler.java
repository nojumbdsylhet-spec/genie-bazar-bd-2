package com.geniebazar.app.adhan;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import java.util.List;

/**
 * Schedules the next occurrence of all 5 daily prayers (Fajr, Dhuhr, Asr, Maghrib, Isha)
 * using AlarmManager.setExactAndAllowWhileIdle with safe fallback when exact alarm
 * permission is restricted by Android OS.
 */
public final class AdhanScheduler {
    private static final String TAG = "GenieBazarAdhan";

    public static final String ACTION_PLAY_ADHAN = "com.geniebazar.app.action.PLAY_ADHAN";
    public static final String EXTRA_WAQT_ID = "waqt_id";
    public static final String EXTRA_WAQT_NAME_BN = "waqt_name_bn";
    public static final String EXTRA_WAQT_NAME_EN = "waqt_name_en";
    public static final String EXTRA_TIME_12 = "time_12";
    public static final String EXTRA_TIME_24 = "time_24";
    public static final String EXTRA_LOCATION = "location_label";
    public static final String EXTRA_TRIGGER_MS = "trigger_ms";
    public static final String EXTRA_DEDUP_KEY = "dedup_key";
    public static final String EXTRA_IS_TEST = "is_test";

    private static final int[] REQUEST_CODES = new int[]{7101, 7102, 7103, 7104, 7105};

    private AdhanScheduler() {}

    public static boolean canScheduleExactAlarms(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        try {
            return am.canScheduleExactAlarms();
        } catch (Throwable t) {
            return false;
        }
    }

    public static void ensureScheduledFromPrefs(Context context) {
        Context app = context.getApplicationContext();
        if (AdhanPreferences.isEnabled(app)) {
            rescheduleAll(app);
        } else {
            cancelAll(app);
        }
    }

    public static void rescheduleAll(Context context) {
        Context app = context.getApplicationContext();
        AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        if (!AdhanPreferences.isEnabled(app)) {
            cancelAll(app);
            return;
        }

        double lat = AdhanPreferences.getLatitude(app);
        double lng = AdhanPreferences.getLongitude(app);
        String school = AdhanPreferences.getSchool(app);
        String label = AdhanPreferences.getLocationLabel(app);
        long now = System.currentTimeMillis();

        List<PrayerTimeCalculator.WaqtSlot> slots =
                PrayerTimeCalculator.buildUpcomingSlots(now, lat, lng, school);

        PrayerTimeCalculator.WaqtSlot earliest = null;
        boolean exactAllowed = canScheduleExactAlarms(app);

        for (PrayerTimeCalculator.WaqtSlot slot : slots) {
            Intent intent = new Intent(app, AdhanAlarmReceiver.class);
            intent.setAction(ACTION_PLAY_ADHAN);
            intent.putExtra(EXTRA_WAQT_ID, slot.id);
            intent.putExtra(EXTRA_WAQT_NAME_BN, slot.nameBn);
            intent.putExtra(EXTRA_WAQT_NAME_EN, slot.nameEn);
            intent.putExtra(EXTRA_TIME_12, slot.formatted12);
            intent.putExtra(EXTRA_TIME_24, slot.time24);
            intent.putExtra(EXTRA_LOCATION, label);
            intent.putExtra(EXTRA_TRIGGER_MS, slot.triggerAtMillis);
            intent.putExtra(EXTRA_DEDUP_KEY, slot.dedupKey);
            intent.putExtra(EXTRA_IS_TEST, false);

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }

            PendingIntent pi = PendingIntent.getBroadcast(app, slot.requestCode, intent, flags);
            am.cancel(pi);

            try {
                if (exactAllowed) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, slot.triggerAtMillis, pi);
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, slot.triggerAtMillis, pi);
                    }
                } else {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, slot.triggerAtMillis, pi);
                    } else {
                        am.set(AlarmManager.RTC_WAKEUP, slot.triggerAtMillis, pi);
                    }
                }
            } catch (SecurityException se) {
                Log.w(TAG, "Exact alarm denied, falling back to inexact allowWhileIdle for " + slot.id, se);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, slot.triggerAtMillis, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, slot.triggerAtMillis, pi);
                }
            }

            if (earliest == null || slot.triggerAtMillis < earliest.triggerAtMillis) {
                earliest = slot;
            }
        }

        String summary = earliest == null
                ? ""
                : (earliest.nameBn + " (" + earliest.nameEn + ") · " + earliest.formatted12);
        AdhanPreferences.saveScheduleMeta(app, now, summary);
        Log.i(TAG, "Scheduled 5 daily Adhan alarms (exact=" + exactAllowed + "). Next: " + summary);
    }

    public static void cancelAll(Context context) {
        Context app = context.getApplicationContext();
        AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }

        for (int reqCode : REQUEST_CODES) {
            Intent intent = new Intent(app, AdhanAlarmReceiver.class);
            intent.setAction(ACTION_PLAY_ADHAN);
            PendingIntent pi = PendingIntent.getBroadcast(app, reqCode, intent, flags);
            am.cancel(pi);
        }
        AdhanPreferences.saveScheduleMeta(app, System.currentTimeMillis(), "");
        Log.i(TAG, "Cancelled all scheduled Adhan alarms.");
    }
}
