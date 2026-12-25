package com.geniebazar.app.adhan;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Permanent local storage for GENIE BAZAR Automatic Adhan settings.
 * Automatic Adhan is ON by default on newly installed apps.
 */
public final class AdhanPreferences {
    public static final String PREFS_NAME = "geniebazar_adhan_prefs";

    private static final String KEY_ENABLED = "adhan_enabled";
    private static final String KEY_VOLUME = "adhan_volume";
    private static final String KEY_LAT = "adhan_lat";
    private static final String KEY_LNG = "adhan_lng";
    private static final String KEY_LOCATION_LABEL = "adhan_location_label";
    private static final String KEY_SCHOOL = "adhan_school";
    private static final String KEY_LAST_PLAYED_KEY = "adhan_last_played_key";
    private static final String KEY_LAST_SCHEDULED_AT = "adhan_last_scheduled_at";
    private static final String KEY_NEXT_SUMMARY = "adhan_next_summary";

    public static final double DEFAULT_LAT = 23.8103;
    public static final double DEFAULT_LNG = 90.4125;
    public static final String DEFAULT_LOCATION_LABEL = "ঢাকা (Dhaka)";
    public static final String DEFAULT_SCHOOL = "hanafi";
    public static final float DEFAULT_VOLUME = 0.9f;

    private AdhanPreferences() {}

    public static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static boolean isEnabled(Context context) {
        return prefs(context).getBoolean(KEY_ENABLED, true);
    }

    public static void setEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply();
    }

    public static float getVolume(Context context) {
        float vol = prefs(context).getFloat(KEY_VOLUME, DEFAULT_VOLUME);
        if (Float.isNaN(vol) || vol < 0f) return 0f;
        if (vol > 1f) return 1f;
        return vol;
    }

    public static void setVolume(Context context, float volume) {
        float clamped = Math.max(0f, Math.min(1f, volume));
        prefs(context).edit().putFloat(KEY_VOLUME, clamped).apply();
    }

    public static double getLatitude(Context context) {
        long bits = prefs(context).getLong(KEY_LAT, Double.doubleToRawLongBits(DEFAULT_LAT));
        return Double.longBitsToDouble(bits);
    }

    public static double getLongitude(Context context) {
        long bits = prefs(context).getLong(KEY_LNG, Double.doubleToRawLongBits(DEFAULT_LNG));
        return Double.longBitsToDouble(bits);
    }

    public static String getLocationLabel(Context context) {
        String label = prefs(context).getString(KEY_LOCATION_LABEL, DEFAULT_LOCATION_LABEL);
        return (label == null || label.trim().isEmpty()) ? DEFAULT_LOCATION_LABEL : label;
    }

    public static String getSchool(Context context) {
        String school = prefs(context).getString(KEY_SCHOOL, DEFAULT_SCHOOL);
        return "shafi".equalsIgnoreCase(school) ? "shafi" : "hanafi";
    }

    public static void saveLocation(Context context, double lat, double lng, String label, String school) {
        SharedPreferences.Editor editor = prefs(context).edit();
        if (!Double.isNaN(lat) && !Double.isInfinite(lat)) {
            editor.putLong(KEY_LAT, Double.doubleToRawLongBits(lat));
        }
        if (!Double.isNaN(lng) && !Double.isInfinite(lng)) {
            editor.putLong(KEY_LNG, Double.doubleToRawLongBits(lng));
        }
        if (label != null && !label.trim().isEmpty()) {
            editor.putString(KEY_LOCATION_LABEL, label.trim());
        }
        if (school != null && !school.trim().isEmpty()) {
            editor.putString(KEY_SCHOOL, "shafi".equalsIgnoreCase(school) ? "shafi" : "hanafi");
        }
        editor.apply();
    }

    public static String getLastPlayedKey(Context context) {
        return prefs(context).getString(KEY_LAST_PLAYED_KEY, "");
    }

    public static void setLastPlayedKey(Context context, String key) {
        prefs(context).edit().putString(KEY_LAST_PLAYED_KEY, key == null ? "" : key).apply();
    }

    public static long getLastScheduledAt(Context context) {
        return prefs(context).getLong(KEY_LAST_SCHEDULED_AT, 0L);
    }

    public static String getNextSummary(Context context) {
        return prefs(context).getString(KEY_NEXT_SUMMARY, "");
    }

    public static void saveScheduleMeta(Context context, long scheduledAtMs, String nextSummary) {
        prefs(context).edit()
                .putLong(KEY_LAST_SCHEDULED_AT, scheduledAtMs)
                .putString(KEY_NEXT_SUMMARY, nextSummary == null ? "" : nextSummary)
                .apply();
    }
}
