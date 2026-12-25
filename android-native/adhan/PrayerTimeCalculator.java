package com.geniebazar.app.adhan;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Exact Java port of src/lib/prayerTimes.ts (Karachi / Islamic Foundation BD: 18 deg / 18 deg).
 * Keeps native Android AlarmManager schedules 100% consistent with the in-app Prayer Times screen.
 */
public final class PrayerTimeCalculator {

    public static final class WaqtSlot {
        public final String id;
        public final String nameBn;
        public final String nameEn;
        public final int requestCode;
        public final int minutesOfDay;
        public final String time24;
        public final String formatted12;
        public final long triggerAtMillis;
        public final String dedupKey;

        public WaqtSlot(
                String id,
                String nameBn,
                String nameEn,
                int requestCode,
                int minutesOfDay,
                String time24,
                String formatted12,
                long triggerAtMillis,
                String dedupKey
        ) {
            this.id = id;
            this.nameBn = nameBn;
            this.nameEn = nameEn;
            this.requestCode = requestCode;
            this.minutesOfDay = minutesOfDay;
            this.time24 = time24;
            this.formatted12 = formatted12;
            this.triggerAtMillis = triggerAtMillis;
            this.dedupKey = dedupKey;
        }
    }

    private PrayerTimeCalculator() {}

    private static double dtr(double d) {
        return (d * Math.PI) / 180.0;
    }

    private static double rtd(double r) {
        return (r * 180.0) / Math.PI;
    }

    private static double dsin(double d) {
        return Math.sin(dtr(d));
    }

    private static double dcos(double d) {
        return Math.cos(dtr(d));
    }

    private static double dtan(double d) {
        return Math.tan(dtr(d));
    }

    private static double darcsin(double x) {
        return rtd(Math.asin(Math.max(-1.0, Math.min(1.0, x))));
    }

    private static double darccos(double x) {
        return rtd(Math.acos(Math.max(-1.0, Math.min(1.0, x))));
    }

    private static double darctan2(double y, double x) {
        return rtd(Math.atan2(y, x));
    }

    private static double darccot(double x) {
        return rtd(Math.atan(1.0 / x));
    }

    private static double fix(double a, double b) {
        double res = a - b * Math.floor(a / b);
        return res < 0.0 ? res + b : res;
    }

    private static double fixAngle(double a) {
        return fix(a, 360.0);
    }

    private static double fixHour(double a) {
        return fix(a, 24.0);
    }

    private static double julianDate(int year, int month, int day) {
        int y = year;
        int m = month;
        if (m <= 2) {
            y -= 1;
            m += 12;
        }
        int A = y / 100;
        int B = 2 - A + (A / 4);
        return Math.floor(365.25 * (y + 4716))
                + Math.floor(30.6001 * (m + 1))
                + day
                + B
                - 1524.5;
    }

    private static double[] sunPosition(double jd) {
        double D = jd - 2451545.0;
        double g = fixAngle(357.529 + 0.98560028 * D);
        double q = fixAngle(280.459 + 0.98564736 * D);
        double L = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2.0 * g));
        double e = 23.439 - 0.00000036 * D;
        double RA = darctan2(dcos(e) * dsin(L), dcos(L)) / 15.0;
        double eqt = q / 15.0 - fixHour(RA);
        double decl = darcsin(dsin(e) * dsin(L));
        return new double[]{decl, eqt};
    }

    private static double midDayAt(double jdBase, double t) {
        double[] pos = sunPosition(jdBase + t);
        return fixHour(12.0 - pos[1]);
    }

    private static double sunAngleTimeAt(double jdBase, double lat, double angle, double t, boolean ccw) {
        double[] pos = sunPosition(jdBase + t);
        double decl = pos[0];
        double noon = midDayAt(jdBase, t);
        double num = -dsin(angle) - dsin(lat) * dsin(decl);
        double den = dcos(lat) * dcos(decl);
        double ratio = den == 0.0 ? 0.0 : Math.max(-0.9999, Math.min(0.9999, num / den));
        double diff = (1.0 / 15.0) * darccos(ratio);
        return noon + (ccw ? -diff : diff);
    }

    private static double asrTimeAt(double jdBase, double lat, int asrFactor, double t) {
        double[] pos = sunPosition(jdBase + t);
        double decl = pos[0];
        double angle = -darccot(asrFactor + dtan(Math.abs(lat - decl)));
        return sunAngleTimeAt(jdBase, lat, angle, t, false);
    }

    private static int hoursToMinutes(double h) {
        int total = (int) Math.round(h * 60.0);
        return ((total % 1440) + 1440) % 1440;
    }

    public static String formatMinutes24(int totalMinutes) {
        int h24 = (totalMinutes / 60) % 24;
        int m = totalMinutes % 60;
        return String.format(Locale.US, "%02d:%02d", h24, m);
    }

    public static String formatMinutes12(int totalMinutes) {
        int h24 = (totalMinutes / 60) % 24;
        int m = totalMinutes % 60;
        String period = h24 >= 12 ? "PM" : "AM";
        int h12 = (h24 % 12 == 0) ? 12 : (h24 % 12);
        return String.format(Locale.US, "%02d:%02d %s", h12, m, period);
    }

    public static int[] computeDailyMinutes(Calendar cal, double lat, double lng, String school) {
        TimeZone tz = cal.getTimeZone();
        double timezoneHours = tz.getOffset(cal.getTimeInMillis()) / 3600000.0;
        int year = cal.get(Calendar.YEAR);
        int month = cal.get(Calendar.MONTH) + 1;
        int day = cal.get(Calendar.DAY_OF_MONTH);
        double jdBase = julianDate(year, month, day) - lng / (15.0 * 24.0);
        int asrFactor = "shafi".equalsIgnoreCase(school) ? 1 : 2;

        double fajr = sunAngleTimeAt(jdBase, lat, 18.0, 5.0 / 24.0, true);
        double dhuhr = midDayAt(jdBase, 12.0 / 24.0);
        double asr = asrTimeAt(jdBase, lat, asrFactor, 15.0 / 24.0);
        double maghrib = sunAngleTimeAt(jdBase, lat, 0.833, 18.0 / 24.0, false);
        double isha = sunAngleTimeAt(jdBase, lat, 18.0, 19.0 / 24.0, false);

        // One refinement pass (matches src/lib/prayerTimes.ts)
        fajr = sunAngleTimeAt(jdBase, lat, 18.0, fajr / 24.0, true);
        dhuhr = midDayAt(jdBase, dhuhr / 24.0) + (2.0 / 60.0);
        asr = asrTimeAt(jdBase, lat, asrFactor, asr / 24.0);
        maghrib = sunAngleTimeAt(jdBase, lat, 0.833, maghrib / 24.0, false) + (2.0 / 60.0);
        isha = sunAngleTimeAt(jdBase, lat, 18.0, isha / 24.0, false);

        double tzAdjust = timezoneHours - lng / 15.0;
        return new int[]{
                hoursToMinutes(fixHour(fajr + tzAdjust)),
                hoursToMinutes(fixHour(dhuhr + tzAdjust)),
                hoursToMinutes(fixHour(asr + tzAdjust)),
                hoursToMinutes(fixHour(maghrib + tzAdjust)),
                hoursToMinutes(fixHour(isha + tzAdjust))
        };
    }

    public static List<WaqtSlot> buildUpcomingSlots(long nowMillis, double lat, double lng, String school) {
        String[] ids = new String[]{"fajr", "dhuhr", "asr", "maghrib", "isha"};
        String[] namesBn = new String[]{"ফজর", "যোহর", "আসর", "মাগরিব", "ইশা"};
        String[] namesEn = new String[]{"Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"};
        int[] reqCodes = new int[]{7101, 7102, 7103, 7104, 7105};

        Calendar today = Calendar.getInstance();
        today.setTimeInMillis(nowMillis);
        Calendar tomorrow = (Calendar) today.clone();
        tomorrow.add(Calendar.DAY_OF_MONTH, 1);

        int[] todayMins = computeDailyMinutes(today, lat, lng, school);
        int[] tomorrowMins = computeDailyMinutes(tomorrow, lat, lng, school);

        List<WaqtSlot> slots = new ArrayList<>(5);
        for (int i = 0; i < 5; i++) {
            Calendar target = (Calendar) today.clone();
            int mins = todayMins[i];
            target.set(Calendar.HOUR_OF_DAY, mins / 60);
            target.set(Calendar.MINUTE, mins % 60);
            target.set(Calendar.SECOND, 0);
            target.set(Calendar.MILLISECOND, 0);

            if (target.getTimeInMillis() <= nowMillis + 5000L) {
                target = (Calendar) tomorrow.clone();
                mins = tomorrowMins[i];
                target.set(Calendar.HOUR_OF_DAY, mins / 60);
                target.set(Calendar.MINUTE, mins % 60);
                target.set(Calendar.SECOND, 0);
                target.set(Calendar.MILLISECOND, 0);
            }

            String time24 = formatMinutes24(mins);
            String dateKey = String.format(
                    Locale.US,
                    "%04d-%02d-%02d",
                    target.get(Calendar.YEAR),
                    target.get(Calendar.MONTH) + 1,
                    target.get(Calendar.DAY_OF_MONTH)
            );
            String dedupKey = dateKey + ":" + ids[i] + ":" + time24;

            slots.add(new WaqtSlot(
                    ids[i],
                    namesBn[i],
                    namesEn[i],
                    reqCodes[i],
                    mins,
                    time24,
                    formatMinutes12(mins),
                    target.getTimeInMillis(),
                    dedupKey
            ));
        }

        return slots;
    }
}
