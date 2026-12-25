package com.geniebazar.app.adhan;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.app.NotificationCompat;

/**
 * Foreground MediaPlayback service that plays the full authentic Adhan audio (res/raw/adhan.mp3)
 * even when the phone screen is locked or GENIE BAZAR is closed / in the background.
 */
public class AdhanPlaybackService extends Service {
    private static final String TAG = "GenieBazarAdhan";

    public static final String CHANNEL_ID = "genie_bazar_adhan_channel";
    public static final int NOTIFICATION_ID = 7200;

    public static final String ACTION_START = "com.geniebazar.app.action.ADHAN_START";
    public static final String ACTION_STOP = "com.geniebazar.app.action.ADHAN_STOP";
    public static final String ACTION_UPDATE_VOLUME = "com.geniebazar.app.action.ADHAN_UPDATE_VOLUME";

    private static volatile boolean sPlaying = false;
    private static volatile String sCurrentLabel = "";

    private MediaPlayer mediaPlayer;
    private PowerManager.WakeLock wakeLock;

    public static boolean isPlaying() {
        return sPlaying;
    }

    public static String getCurrentLabel() {
        return sCurrentLabel == null ? "" : sCurrentLabel;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;

        if (ACTION_STOP.equals(action)) {
            stopPlaybackAndSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_UPDATE_VOLUME.equals(action)) {
            float vol = AdhanPreferences.getVolume(this);
            if (mediaPlayer != null) {
                try {
                    mediaPlayer.setVolume(vol, vol);
                } catch (Throwable ignored) {
                }
            }
            return START_NOT_STICKY;
        }

        boolean isTest = intent != null && intent.getBooleanExtra(AdhanScheduler.EXTRA_IS_TEST, false);
        String nameBn = intent != null ? intent.getStringExtra(AdhanScheduler.EXTRA_WAQT_NAME_BN) : null;
        String nameEn = intent != null ? intent.getStringExtra(AdhanScheduler.EXTRA_WAQT_NAME_EN) : null;
        String time12 = intent != null ? intent.getStringExtra(AdhanScheduler.EXTRA_TIME_12) : null;
        String location = intent != null ? intent.getStringExtra(AdhanScheduler.EXTRA_LOCATION) : null;

        if (nameBn == null || nameBn.trim().isEmpty()) nameBn = "নামাজের সময়";
        if (nameEn == null || nameEn.trim().isEmpty()) nameEn = "Prayer";
        if (time12 == null) time12 = "";
        if (location == null || location.trim().isEmpty()) {
            location = AdhanPreferences.getLocationLabel(this);
        }

        String title = isTest
                ? "আজান টেস্ট · " + nameBn + " (" + nameEn + ")"
                : nameBn + " (" + nameEn + ") নামাজের ওয়াক্ত হয়েছে";
        String body = time12.isEmpty()
                ? location + " — আজান চলছে"
                : location + " — সময়: " + time12;

        sCurrentLabel = nameBn + " (" + nameEn + ")";

        Notification notification = buildNotification(title, body);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Throwable t) {
            Log.e(TAG, "startForeground failed", t);
            stopPlaybackAndSelf();
            return START_NOT_STICKY;
        }

        startAudio(isTest);
        return START_NOT_STICKY;
    }

    private void startAudio(boolean isTest) {
        releasePlayer();
        acquireWakeLock();

        float volume = AdhanPreferences.getVolume(this);
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();

        try {
            int rawResId = getResources().getIdentifier("adhan", "raw", getPackageName());
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(attrs);

            if (rawResId != 0) {
                Uri uri = Uri.parse("android.resource://" + getPackageName() + "/" + rawResId);
                mp.setDataSource(this, uri);
            } else {
                Uri fallback = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (fallback == null) {
                    fallback = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }
                if (fallback == null) {
                    Log.w(TAG, "No raw/adhan.mp3 or fallback alarm tone available.");
                    stopPlaybackAndSelf();
                    return;
                }
                mp.setDataSource(this, fallback);
            }

            mp.setVolume(volume, volume);
            mp.setLooping(false);
            mp.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            mp.setOnCompletionListener(player -> stopPlaybackAndSelf());
            mp.setOnErrorListener((player, what, extra) -> {
                Log.e(TAG, "MediaPlayer error what=" + what + " extra=" + extra);
                stopPlaybackAndSelf();
                return true;
            });

            mp.prepare();
            mp.start();
            mediaPlayer = mp;
            sPlaying = true;
            Log.i(TAG, "Adhan audio started (isTest=" + isTest + ", vol=" + volume + ")");
        } catch (Throwable t) {
            Log.e(TAG, "Failed to play Adhan audio", t);
            stopPlaybackAndSelf();
        }
    }

    private void acquireWakeLock() {
        releaseWakeLock();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;
        try {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GenieBazar:AdhanPlaybackWake");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(4L * 60L * 1000L); // safety cap 4 min (> 2m34s full Adhan)
        } catch (Throwable ignored) {
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null) {
            try {
                if (wakeLock.isHeld()) wakeLock.release();
            } catch (Throwable ignored) {
            }
            wakeLock = null;
        }
    }

    private void releasePlayer() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Throwable ignored) {
            }
            try {
                mediaPlayer.release();
            } catch (Throwable ignored) {
            }
            mediaPlayer = null;
        }
        sPlaying = false;
    }

    private void stopPlaybackAndSelf() {
        releasePlayer();
        releaseWakeLock();
        sCurrentLabel = "";
        try {
            stopForeground(true);
        } catch (Throwable ignored) {
        }
        stopSelf();
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
        if (existing != null) return;

        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Prayer Times & Automatic Adhan",
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Plays the authentic Adhan and displays alerts at each prayer time.");
        channel.enableVibration(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        // Audio is played directly by MediaPlayer inside AdhanPlaybackService
        channel.setSound(null, null);
        nm.createNotificationChannel(channel);
    }

    private Notification buildNotification(String title, String body) {
        int smallIcon = getApplicationInfo().icon;
        if (smallIcon == 0) {
            smallIcon = android.R.drawable.ic_lock_idle_alarm;
        }

        Intent openAppIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (openAppIntent == null) {
            openAppIntent = new Intent();
        }
        openAppIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentPi = PendingIntent.getActivity(this, 7201, openAppIntent, piFlags);

        Intent stopIntent = new Intent(this, AdhanPlaybackService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 7202, stopIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(smallIcon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(contentPi)
                .addAction(android.R.drawable.ic_media_pause, "আজান বন্ধ করুন", stopPi)
                .build();
    }

    @Override
    public void onDestroy() {
        releasePlayer();
        releaseWakeLock();
        sCurrentLabel = "";
        super.onDestroy();
    }
}
