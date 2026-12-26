import { App as CapApp } from '@capacitor/app';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  BellRing,
  Clock,
  LocateFixed,
  MapPin,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  countGrantedAdhanPermissions,
  getAdhanState,
  isNativeAndroidAdhan,
  openAndroidAppDetailsSettings,
  openAndroidBatterySettings,
  openAndroidExactAlarmSettings,
  openAndroidNotificationSettings,
  readLastPlayedAdhanKey,
  readPersistedAdhanEnabled,
  readPersistedAdhanVolume,
  refreshAdhanPermissions,
  requestNativeAdhanPermissions,
  setNativeAdhanEnabled,
  setNativeAdhanVolume,
  startNativeTestAdhan,
  stopNativeAdhan,
  syncNativeAdhanSchedule,
  writeLastPlayedAdhanKey,
  type AdhanPermissions,
} from '../lib/adhanBridge.ts';
import {
  playAzanSound,
  setAzanAudioVolume,
  stopAzanSound,
} from '../lib/azanAudio.ts';
import { buildShareUrl } from '../lib/share.ts';
import {
  BANGLADESH_PRESETS,
  calculatePrayerSchedule,
  type AsrSchool,
  type PrayerWaqt,
} from '../lib/prayerTimes.ts';
import { AdhanPermissionSetup } from './AdhanPermissionSetup.tsx';
import { ShareModalTrigger } from './UniversalShare.tsx';

interface PrayerTimesViewProps {
  enabled?: boolean;
  onBackToStore: () => void;
}

const LOCATION_STORAGE_KEY = 'geniebazar_prayer_location_v1';

interface SavedLocation {
  lat: number;
  lng: number;
  label: string;
  source: 'gps' | 'preset';
}

const DEFAULT_LOCATION: SavedLocation = {
  lat: BANGLADESH_PRESETS[0].lat,
  lng: BANGLADESH_PRESETS[0].lng,
  label: BANGLADESH_PRESETS[0].name,
  source: 'preset',
};

function readSavedLocation(): SavedLocation {
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return DEFAULT_LOCATION;
    const parsed = JSON.parse(raw) as Partial<SavedLocation>;
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      typeof parsed.label === 'string'
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        label: parsed.label,
        source: parsed.source === 'gps' ? 'gps' : 'preset',
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCATION;
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const SCHOOL_STORAGE_KEY = 'geniebazar_prayer_school_v1';

function readSavedSchool(): AsrSchool {
  try {
    return window.localStorage.getItem(SCHOOL_STORAGE_KEY) === 'shafi' ? 'shafi' : 'hanafi';
  } catch {
    return 'hanafi';
  }
}

export function PrayerTimesView({
  enabled = true,
  onBackToStore,
}: PrayerTimesViewProps) {
  const isAndroidNative = useMemo(() => isNativeAndroidAdhan(), []);
  const [now, setNow] = useState<Date>(() => new Date());
  const [location, setLocation] = useState<SavedLocation>(() => readSavedLocation());
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [school, setSchool] = useState<AsrSchool>(() => readSavedSchool());

  // Automatic Adhan is ON by default for new installs / first visits
  const [autoAdhanEnabled, setAutoAdhanEnabled] = useState<boolean>(() =>
    readPersistedAdhanEnabled()
  );
  const [volume, setVolume] = useState<number>(() => readPersistedAdhanVolume());
  const [azanPlaying, setAzanPlaying] = useState(false);
  const [playingLabel, setPlayingLabel] = useState('');
  const [audioNote, setAudioNote] = useState('');
  const [nativeNextSummary, setNativeNextSummary] = useState('');
  const [pluginAvailable, setPluginAvailable] = useState(false);
  const [checkingPermissions, setCheckingPermissions] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [androidPermissions, setAndroidPermissions] = useState<AdhanPermissions>(() => ({
    notifications:
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted',
    exactAlarms: !isAndroidNative,
    batteryOptimizationIgnored: !isAndroidNative,
    sdkInt: 0,
  }));

  const [browserNotifPermission, setBrowserNotifPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const [activeAlert, setActiveAlert] = useState<{
    title: string;
    message: string;
    time: string;
  } | null>(null);

  const lastTriggeredKeyRef = useRef<string>(readLastPlayedAdhanKey());
  const gpsAttemptedRef = useRef(false);

  // Save location and calculation school locally
  useEffect(() => {
    try {
      window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(location));
    } catch {
      // ignore storage errors
    }
  }, [location]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SCHOOL_STORAGE_KEY, school);
    } catch {
      // ignore storage errors
    }
  }, [school]);

  const refreshAdhanStateNow = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setCheckingPermissions(true);
      try {
        const state = await getAdhanState();
        setAutoAdhanEnabled(state.enabled);
        setVolume(state.volume);
        setPluginAvailable(state.pluginAvailable);
        if (state.isNativeAndroid && state.pluginAvailable) {
          setAzanPlaying(state.playing);
          setPlayingLabel(state.playingLabel);
          setNativeNextSummary(state.nextSummary);
          setAndroidPermissions(state.permissions);
        } else if (!state.isNativeAndroid) {
          setAndroidPermissions((prev) => ({
            ...prev,
            notifications:
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted',
          }));
        }
      } finally {
        if (showSpinner) setCheckingPermissions(false);
      }
    },
    []
  );

  // Load initial Adhan state, poll native playback status, and auto re-check permissions on resume
  useEffect(() => {
    void refreshAdhanStateNow(false);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshAdhanStateNow(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let removeCapListener: (() => void) | null = null;
    if (isAndroidNative) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void refreshAdhanStateNow(false);
        }
      })
        .then((handle) => {
          removeCapListener = () => {
            void handle.remove();
          };
        })
        .catch(() => {
          // ignore if unavailable
        });
    }

    const pollId = isAndroidNative
      ? window.setInterval(() => {
          void refreshAdhanStateNow(false);
        }, 4000)
      : null;

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (removeCapListener) removeCapListener();
      if (pollId !== null) window.clearInterval(pollId);
    };
  }, [isAndroidNative, refreshAdhanStateNow]);

  // Keep native Android AlarmManager schedule synchronized whenever settings change
  useEffect(() => {
    if (!isAndroidNative) return;
    let cancelled = false;
    void syncNativeAdhanSchedule({
      lat: location.lat,
      lng: location.lng,
      locationLabel: location.label,
      school,
      enabled: autoAdhanEnabled,
      volume,
    }).then((state) => {
      if (!cancelled && state) {
        setNativeNextSummary(state.nextSummary);
        setAndroidPermissions(state.permissions);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isAndroidNative, location.lat, location.lng, location.label, school, autoAdhanEnabled, volume]);

  // Apply volume live to Web audio
  useEffect(() => {
    setAzanAudioVolume(volume);
  }, [volume]);

  // Stop playback on unmount on Web (native Android service continues in background)
  useEffect(() => {
    return () => {
      if (!isAndroidNative) {
        stopAzanSound();
      }
    };
  }, [isAndroidNative]);

  // Real-time 1-second digital clock ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const detectCurrentLocation = useCallback((silentError = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (!silentError) {
        setLocationNote('আপনার ব্রাউজারে GPS লোকেশন সমর্থিত নয়; শহর নির্বাচন করুন।');
      }
      return;
    }

    setLocating(true);
    if (!silentError) setLocationNote('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = `${lat.toFixed(3)}°N, ${lng.toFixed(3)}°E`;

        try {
          const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=bn`
          );
          if (res.ok) {
            const geo = (await res.json()) as {
              city?: string;
              locality?: string;
              principalSubdivision?: string;
              countryName?: string;
            };
            const parts = [geo.locality || geo.city, geo.principalSubdivision]
              .filter(Boolean)
              .slice(0, 2);
            if (parts.length > 0) {
              label = parts.join(', ');
            }
          }
        } catch {
          // keep coordinate label if offline
        }

        setLocation({ lat, lng, label, source: 'gps' });
        setPermissionDenied(false);
        setLocationNote('আপনার বর্তমান লোকেশন অনুযায়ী সময়সূচি আপডেট হয়েছে।');
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err && err.code === err.PERMISSION_DENIED) {
          setPermissionDenied(true);
          setLocationNote(
            'লোকেশন পারমিশন পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে লোকেশন অনুমতি দিন অথবা নিচ থেকে আপনার জেলা নির্বাচন করুন।'
          );
        } else if (!silentError) {
          setLocationNote(
            'বর্তমান লোকেশন নির্ণয় করা যায়নি। তালিকা থেকে আপনার জেলা নির্বাচন করুন অথবা ব্রাউজার থেকে অনুমতি দিন।'
          );
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }, []);

  // Automatically attempt geolocation once on open
  useEffect(() => {
    if (gpsAttemptedRef.current) return;
    gpsAttemptedRef.current = true;
    detectCurrentLocation(true);
  }, [detectCurrentLocation]);

  const schedule = useMemo(
    () => calculatePrayerSchedule(now, location.lat, location.lng, school),
    [now, location.lat, location.lng, school]
  );

  const handleStopAdhan = useCallback(async () => {
    stopAzanSound();
    if (isAndroidNative) {
      await stopNativeAdhan();
    }
    setAzanPlaying(false);
    setPlayingLabel('');
    setAudioNote('');
  }, [isAndroidNative]);

  const handleToggleAutoAdhan = useCallback(async () => {
    const nextEnabled = !autoAdhanEnabled;
    setAutoAdhanEnabled(nextEnabled);
    setAudioNote('');
    const updated = await setNativeAdhanEnabled(nextEnabled);
    if (updated.isNativeAndroid) {
      setNativeNextSummary(updated.nextSummary);
      setAndroidPermissions(updated.permissions);
      if (!nextEnabled) {
        setAzanPlaying(false);
        setPlayingLabel('');
      }
    } else if (!nextEnabled) {
      stopAzanSound();
      setAzanPlaying(false);
      setPlayingLabel('');
    }
  }, [autoAdhanEnabled]);

  const handleVolumeChange = useCallback(
    async (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      setVolume(clamped);
      setAzanAudioVolume(clamped);
      await setNativeAdhanVolume(clamped);
    },
    []
  );

  const triggerPrayerAlert = useCallback(
    async (waqt: PrayerWaqt, isTest = false) => {
      const title = isTest
        ? `আজান টেস্ট (${waqt.nameBn} · ${waqt.nameEn})`
        : `${waqt.nameBn} (${waqt.nameEn}) নামাজের ওয়াক্ত হয়েছে`;
      const message = `${location.label} — সময়: ${waqt.formatted12}`;

      setActiveAlert({ title, message, time: waqt.formatted12 });
      setAudioNote('');

      // On native Android APK, use foreground MediaPlayback service for both Test & scheduled playback
      if (isAndroidNative && isTest) {
        const started = await startNativeTestAdhan({
          nameBn: waqt.nameBn,
          nameEn: waqt.nameEn,
          time12: waqt.formatted12,
          locationLabel: location.label,
        });
        if (started) {
          setAzanPlaying(true);
          setPlayingLabel(`${waqt.nameBn} (${waqt.nameEn})`);
          return;
        }
      }

      if (
        !isAndroidNative &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(title, { body: message });
        } catch {
          // ignore browser notification error
        }
      }

      // Always play on Test Adhan; play automatically on prayer time when Automatic Adhan is ON
      if (isTest || autoAdhanEnabled) {
        setAzanPlaying(true);
        setPlayingLabel(`${waqt.nameBn} (${waqt.nameEn})`);
        playAzanSound({
          volume,
          onEnded: () => {
            setAzanPlaying(false);
            setPlayingLabel('');
          },
          onError: (msg) => {
            setAudioNote(msg);
          },
        });
      }
    },
    [autoAdhanEnabled, isAndroidNative, location.label, volume]
  );

  // Automatic Web watcher for every Waqt (skips stale >10m missed alarms & prevents duplicates)
  // On native Android APK, AlarmManager + AdhanPlaybackService handles background/locked playback natively.
  useEffect(() => {
    if (isAndroidNative || !autoAdhanEnabled) return;

    const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    for (const waqt of schedule.waqts) {
      const diffMinutes = nowMinutes - waqt.minutes;
      // Trigger only at the exact minute or within 10 minutes if tab woke briefly after sleep
      if (diffMinutes >= 0 && diffMinutes <= 10) {
        const key = `${dateKey}:${waqt.id}:${waqt.time24}`;
        if (lastTriggeredKeyRef.current !== key) {
          lastTriggeredKeyRef.current = key;
          writeLastPlayedAdhanKey(key);
          void triggerPrayerAlert(waqt, false);
        }
        break;
      }
    }
  }, [autoAdhanEnabled, isAndroidNative, now, schedule.waqts, triggerPrayerAlert]);

  const handleRequestNotifications = async () => {
    if (isAndroidNative) {
      const perms = await requestNativeAdhanPermissions();
      if (perms) {
        setAndroidPermissions(perms);
        if (!perms.notifications) {
          await openAndroidNotificationSettings();
        }
      }
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserNotifPermission(result);
    } catch {
      // ignore permission errors
    }
  };

  // Real-time Digital Clock formatting (Hours : Minutes : Seconds + AM/PM)
  const hours24 = now.getHours();
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const clockDisplay = `${String(hours12).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  const dateBangla = new Intl.DateTimeFormat('bn-BD', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  const dateEnglish = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(now);

  if (!enabled) {
    return (
      <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-10">
        <div className="bg-white border border-[#003B24]/15 rounded-2xl p-8 text-center space-y-4">
          <Clock className="w-10 h-10 text-[#008A2E] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#003B24]">
            Prayer Times
          </h1>
          <p className="text-sm text-[#003B24]/75">
            This feature is currently turned off by Admin.
          </p>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Store</span>
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
      {/* Top Hero Banner with Real-Time Digital Clock & Date (matches website emerald theme) */}
      <section className="rounded-2xl bg-gradient-to-br from-[#003B24] via-[#045232] to-[#007036] text-white p-5 sm:p-8 border border-[#008A2E]/50 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD43B]/15 border border-[#FFD43B]/35 text-[11px] sm:text-xs font-semibold text-[#FFD43B]">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Prayer Times · পাঁচ ওয়াক্ত নামাজের সময়সূচী</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Prayer Times
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-white/90">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 border border-white/15">
                <MapPin className="w-4 h-4 text-[#FFD43B] shrink-0" aria-hidden="true" />
                <span className="font-medium">{location.label}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 border border-white/15 font-mono-num text-xs">
                সূর্যোদয়: {schedule.sunriseFormatted}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => detectCurrentLocation(false)}
                disabled={locating}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-white transition-colors cursor-pointer disabled:opacity-60"
              >
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{locating ? 'লোকেশন খুঁজছে...' : 'বর্তমান লোকেশন ব্যবহার করুন'}</span>
              </button>

              <select
                aria-label="জেলা নির্বাচন করুন"
                value={
                  BANGLADESH_PRESETS.some((p) => p.name === location.label)
                    ? location.label
                    : ''
                }
                onChange={(e) => {
                  const found = BANGLADESH_PRESETS.find((p) => p.name === e.target.value);
                  if (found) {
                    setLocation({
                      lat: found.lat,
                      lng: found.lng,
                      label: found.name,
                      source: 'preset',
                    });
                    setLocationNote(`${found.name} অনুযায়ী সময়সূচি দেখানো হচ্ছে।`);
                  }
                }}
                className="h-9 px-3 rounded-lg bg-white/15 border border-white/25 text-xs font-medium text-white focus:outline-none cursor-pointer"
              >
                <option value="" className="text-[#003B24]">
                  জেলা পরিবর্তন করুন...
                </option>
                {BANGLADESH_PRESETS.map((p) => (
                  <option key={p.name} value={p.name} className="text-[#003B24]">
                    {p.name}
                  </option>
                ))}
              </select>

              <ShareModalTrigger
                url={buildShareUrl({ view: 'prayer' })}
                title={`Prayer Times (${location.label}) — GENIE BAZAR`}
                text={`${location.label}-এর পাঁচ ওয়াক্ত নামাজের সময়সূচি দেখুন GENIE BAZAR ওয়েবসাইটে (পরবর্তী: ${schedule.nextWaqt.nameBn} ${schedule.nextWaqt.formatted12}):`}
                label="Share"
                modalTag="নামাজের সময়সূচি শেয়ার"
                variant="glass"
                size="sm"
                ariaLabel="Share Prayer Times page"
              />
            </div>

            {permissionDenied ? (
              <div className="rounded-xl bg-[#FFD43B]/15 border border-[#FFD43B]/45 px-3.5 py-2.5 text-xs text-white leading-relaxed">
                <strong className="text-[#FFD43B]">Location Permission Needed:</strong>{' '}
                আপনি ডিভাইসের লোকেশন পারমিশন দেননি, তাই আপাতত নির্বাচিত জেলার ({location.label}) সময়সূচি দেখানো হচ্ছে। সঠিক লোকেশনের জন্য ব্রাউজারে Location অনুমতি দিন।
              </div>
            ) : locationNote ? (
              <p className="text-xs text-[#FFD43B]/95">{locationNote}</p>
            ) : null}
          </div>

          {/* Large Real-Time Digital Clock + Date Below */}
          <div className="rounded-2xl bg-white/12 backdrop-blur-sm border border-white/20 px-6 py-5 sm:px-8 sm:py-6 text-center lg:text-right shrink-0">
            <span className="text-[11px] uppercase tracking-wider text-white/75 font-semibold block mb-1">
              Real-Time Digital Clock
            </span>
            <div className="flex items-baseline justify-center lg:justify-end gap-2">
              <span className="font-mono-num text-4xl sm:text-5xl font-bold tracking-tight text-[#FFD43B]">
                {clockDisplay}
              </span>
              <span className="font-mono-num text-base sm:text-lg font-bold text-white/90">
                {period}
              </span>
            </div>
            <p className="text-sm sm:text-base font-semibold text-white mt-2">
              {dateBangla}
            </p>
            <p className="text-xs text-white/75 mt-0.5 font-mono-num">
              {dateEnglish}
            </p>
            <div className="mt-3 pt-3 border-t border-white/15 text-xs text-[#4ADE80] font-semibold">
              পরবর্তী ওয়াক্ত: {schedule.nextWaqt.nameBn} ({schedule.nextWaqt.formatted12}) · বাকি{' '}
              <span className="font-mono-num">{formatCountdown(schedule.secondsUntilNext)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Active Waqt Notification Banner */}
      {activeAlert ? (
        <section
          role="status"
          className="rounded-2xl bg-[#EAF7E8] border-2 border-[#008A2E] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#008A2E] text-white flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display font-bold text-sm sm:text-base text-[#003B24]">
                {activeAlert.title}
              </h2>
              <p className="text-xs text-[#003B24]/80">{activeAlert.message}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {azanPlaying ? (
              <button
                type="button"
                onClick={() => void handleStopAdhan()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-[#ffe066] cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>আজান বন্ধ করুন</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setActiveAlert(null)}
              className="px-3 py-2 rounded-lg border border-[#003B24]/20 bg-white text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </div>
        </section>
      ) : null}

      {/* Integrated Automatic Adhan Settings & Playback Status */}
      <section
        aria-label="স্বয়ংক্রিয় আজান সেটিংস"
        className="bg-white border border-[#003B24]/15 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#003B24]">
                Automatic Adhan · স্বয়ংক্রিয় আজান
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  azanPlaying
                    ? 'bg-[#FFD43B] text-[#003B24]'
                    : autoAdhanEnabled
                    ? 'bg-[#EAF7E8] text-[#008A2E] border border-[#008A2E]/30'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {azanPlaying
                  ? `Playing${playingLabel ? `: ${playingLabel}` : ''}`
                  : autoAdhanEnabled
                  ? 'Scheduled · চালু আছে'
                  : 'Off · বন্ধ আছে'}
              </span>
            </div>
            <p className="text-xs text-[#003B24]/75">
              পরবর্তী ওয়াক্ত:{' '}
              <strong className="text-[#003B24]">
                {schedule.nextWaqt.nameBn} ({schedule.nextWaqt.nameEn}) — {schedule.nextWaqt.formatted12}
              </strong>
              {isAndroidNative && nativeNextSummary ? ` · Native Alarm: ${nativeNextSummary}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Master Switch (ON by default) */}
            <button
              type="button"
              role="switch"
              aria-checked={autoAdhanEnabled}
              onClick={() => void handleToggleAutoAdhan()}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                autoAdhanEnabled
                  ? 'bg-[#008A2E] text-white hover:bg-[#003B24]'
                  : 'bg-[#EAF7E8] text-[#003B24] border border-[#003B24]/20 hover:bg-[#d5efd1]'
              }`}
            >
              <span
                className={`w-9 h-5 rounded-full relative transition-colors flex items-center px-0.5 ${
                  autoAdhanEnabled ? 'bg-[#FFD43B]' : 'bg-[#003B24]/25'
                }`}
                aria-hidden="true"
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    autoAdhanEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
              <span>Automatic Adhan: {autoAdhanEnabled ? 'ON' : 'OFF'}</span>
            </button>

            {/* Test Adhan / Stop Adhan */}
            {azanPlaying ? (
              <button
                type="button"
                onClick={() => void handleStopAdhan()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFD43B] text-[#003B24] text-xs sm:text-sm font-bold hover:bg-[#ffe066] cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Stop Adhan · আজান বন্ধ</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void triggerPrayerAlert(schedule.nextWaqt, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#008A2E]/35 bg-[#EAF7E8] text-xs sm:text-sm font-bold text-[#003B24] hover:bg-[#d5efd1] cursor-pointer"
              >
                <BellRing className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
                <span>Test Adhan · টেস্ট আজান</span>
              </button>
            )}
          </div>
        </div>

        {/* Volume Slider, Calculation School & Back */}
        <div className="pt-3 border-t border-[#003B24]/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-[220px] flex-1 max-w-xs">
            <button
              type="button"
              aria-label={volume === 0 ? 'Unmute Adhan' : 'Mute Adhan'}
              onClick={() => void handleVolumeChange(volume === 0 ? 0.9 : 0)}
              className="p-2 rounded-lg border border-[#003B24]/15 text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
            >
              {volume === 0 ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
              )}
            </button>
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#003B24]/80">
                <span>Adhan Volume</span>
                <span className="font-mono-num">{Math.round(volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => void handleVolumeChange(Number(e.target.value) / 100)}
                aria-label="Adhan volume"
                className="w-full accent-[#008A2E] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#003B24]/15 bg-[#EAF7E8]/50 p-1">
              <button
                type="button"
                onClick={() => setSchool('hanafi')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  school === 'hanafi'
                    ? 'bg-[#008A2E] text-white'
                    : 'text-[#003B24] hover:bg-white'
                }`}
              >
                হানাফি
              </button>
              <button
                type="button"
                onClick={() => setSchool('shafi')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  school === 'shafi'
                    ? 'bg-[#008A2E] text-white'
                    : 'text-[#003B24] hover:bg-white'
                }`}
              >
                শাফেয়ি
              </button>
            </div>

            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>শপে ফিরুন</span>
            </button>
          </div>
        </div>

        {audioNote ? (
          <div className="rounded-xl bg-[#FFF8E1] border border-[#FFD43B] px-3.5 py-2.5 text-xs text-[#003B24] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{audioNote}</span>
          </div>
        ) : null}

        {/* Compact Permission Summary Bar + Full Permission Setup Screen Button */}
        {(() => {
          const readyCount = countGrantedAdhanPermissions(androidPermissions);
          const allReady = readyCount === 3;
          const handleOpenNotifications = async () => {
            if (isAndroidNative && pluginAvailable) {
              const perms = await requestNativeAdhanPermissions();
              if (perms) {
                setAndroidPermissions(perms);
                if (!perms.notifications) {
                  await openAndroidNotificationSettings();
                }
              } else {
                await openAndroidNotificationSettings();
              }
              return;
            }
            await handleRequestNotifications();
          };
          const handleOpenExactAlarm = async () => {
            if (isAndroidNative && pluginAvailable) {
              await openAndroidExactAlarmSettings();
              const latest = await refreshAdhanPermissions();
              if (latest) setAndroidPermissions(latest);
            } else {
              setShowPermissionModal(true);
            }
          };
          const handleOpenBattery = async () => {
            if (isAndroidNative && pluginAvailable) {
              await openAndroidBatterySettings();
              const latest = await refreshAdhanPermissions();
              if (latest) setAndroidPermissions(latest);
            } else {
              setShowPermissionModal(true);
            }
          };
          const handleOpenAppInfo = async () => {
            if (isAndroidNative && pluginAvailable) {
              await openAndroidAppDetailsSettings();
            } else {
              setShowPermissionModal(true);
            }
          };

          return (
            <div className="space-y-3">
              {/* Alert Banner if on Android APK and any required permission is missing */}
              {isAndroidNative && (!pluginAvailable || !allReady) ? (
                <div className="rounded-xl bg-[#FFF8E1] border border-[#FFD43B] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs text-[#003B24]">
                    <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
                    <span>
                      {pluginAvailable
                        ? `Automatic Adhan setup: ${readyCount}/3 permissions ready. Missing permissions may block background Adhan.`
                        : 'Update to the latest GENIE BAZAR Android APK to activate native background Adhan alarms.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPermissionModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Permission Setup</span>
                  </button>
                </div>
              ) : null}

              {/* Embedded Permission Status Screen */}
              <AdhanPermissionSetup
                isAndroidNative={isAndroidNative}
                pluginAvailable={pluginAvailable}
                permissions={androidPermissions}
                checking={checkingPermissions}
                nextSummary={nativeNextSummary}
                onRefresh={() => void refreshAdhanStateNow(true)}
                onRequestNotifications={() => void handleOpenNotifications()}
                onOpenExactAlarmSettings={() => void handleOpenExactAlarm()}
                onOpenBatterySettings={() => void handleOpenBattery()}
                onOpenAppDetailsSettings={() => void handleOpenAppInfo()}
                mode="panel"
              />

              {/* Quick web notification toggle when running in a standard browser */}
              {!isAndroidNative && browserNotifPermission !== 'unsupported' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-[11px] text-[#003B24]/70">
                    ব্রাউজার নোটিফিকেশন:{' '}
                    <strong className="text-[#003B24]">
                      {browserNotifPermission === 'granted' ? 'চালু আছে' : 'চালু নেই'}
                    </strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRequestNotifications()}
                      disabled={browserNotifPermission === 'granted'}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        browserNotifPermission === 'granted'
                          ? 'bg-[#EAF7E8] text-[#008A2E] border-[#008A2E]/30'
                          : 'bg-white text-[#003B24] border-[#003B24]/20 hover:bg-[#EAF7E8]'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {browserNotifPermission === 'granted'
                          ? 'নোটিফিকেশন চালু আছে'
                          : 'নোটিফিকেশন চালু করুন'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPermissionModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#003B24]/20 bg-white text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#008A2E]" aria-hidden="true" />
                      <span>Full Setup Guide</span>
                    </button>
                  </div>
                </div>
              ) : null}

              {showPermissionModal ? (
                <AdhanPermissionSetup
                  isAndroidNative={isAndroidNative}
                  pluginAvailable={pluginAvailable}
                  permissions={androidPermissions}
                  checking={checkingPermissions}
                  nextSummary={nativeNextSummary}
                  onRefresh={() => void refreshAdhanStateNow(true)}
                  onRequestNotifications={() => void handleOpenNotifications()}
                  onOpenExactAlarmSettings={() => void handleOpenExactAlarm()}
                  onOpenBatterySettings={() => void handleOpenBattery()}
                  onOpenAppDetailsSettings={() => void handleOpenAppInfo()}
                  onClose={() => setShowPermissionModal(false)}
                  mode="modal"
                />
              ) : null}
            </div>
          );
        })()}
      </section>

      {/* Five Waqt Prayer Cards */}
      <section aria-label="পাঁচ ওয়াক্ত নামাজের সময়">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {schedule.waqts.map((waqt) => {
            const isNext = schedule.nextWaqt.id === waqt.id;
            const isCurrent = schedule.activeWaqt === waqt.id;
            return (
              <article
                key={waqt.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-3 transition-all shadow-sm ${
                  isNext
                    ? 'bg-[#EAF7E8] border-2 border-[#008A2E]'
                    : isCurrent
                    ? 'bg-white border-2 border-[#FFD43B]'
                    : 'bg-white border-[#003B24]/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#003B24]">
                      {waqt.nameBn}
                    </h2>
                    <span className="text-xs font-medium text-[#003B24]/65">
                      {waqt.nameEn}
                    </span>
                  </div>
                  {isNext ? (
                    <span className="px-2.5 py-1 rounded-full bg-[#008A2E] text-white text-[11px] font-bold">
                      পরবর্তী
                    </span>
                  ) : isCurrent ? (
                    <span className="px-2.5 py-1 rounded-full bg-[#FFD43B] text-[#003B24] text-[11px] font-bold">
                      চলমান
                    </span>
                  ) : null}
                </div>

                <div className="pt-2 border-t border-[#003B24]/10 flex items-baseline justify-between">
                  <span className="font-mono-num text-2xl font-bold text-[#003B24]">
                    {waqt.formatted12}
                  </span>
                  <span className="font-mono-num text-xs text-[#003B24]/55">
                    {waqt.time24}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
