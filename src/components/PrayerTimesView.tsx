import {
  ArrowLeft,
  Bell,
  BellRing,
  Clock,
  LocateFixed,
  MapPin,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playAzanSound, stopAzanSound } from '../lib/azanAudio.ts';
import { buildShareUrl } from '../lib/share.ts';
import {
  BANGLADESH_PRESETS,
  calculatePrayerSchedule,
  type AsrSchool,
  type PrayerWaqt,
} from '../lib/prayerTimes.ts';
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

export function PrayerTimesView({
  enabled = true,
  onBackToStore,
}: PrayerTimesViewProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [location, setLocation] = useState<SavedLocation>(() => readSavedLocation());
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [school, setSchool] = useState<AsrSchool>('hanafi');

  // Azan Sound is OFF by default per requirement
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [muted, setMuted] = useState(false);
  const [azanPlaying, setAzanPlaying] = useState(false);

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

  const lastTriggeredKeyRef = useRef<string>('');
  const gpsAttemptedRef = useRef(false);

  // Save location locally
  useEffect(() => {
    try {
      window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(location));
    } catch {
      // ignore storage errors
    }
  }, [location]);

  // Stop any playing Azan on unmount or when Sound OFF / Muted
  useEffect(() => {
    if (!soundEnabled || muted) {
      stopAzanSound();
      setAzanPlaying(false);
    }
  }, [soundEnabled, muted]);

  useEffect(() => {
    return () => {
      stopAzanSound();
    };
  }, []);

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

  const triggerPrayerAlert = useCallback(
    (waqt: PrayerWaqt, isTest = false) => {
      const title = isTest
        ? `নামাজের সময় নোটিফিকেশন টেস্ট (${waqt.nameBn})`
        : `${waqt.nameBn} (${waqt.nameEn}) নামাজের ওয়াক্ত হয়েছে`;
      const message = `${location.label} — সময়: ${waqt.formatted12}`;

      setActiveAlert({ title, message, time: waqt.formatted12 });

      if (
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

      if (soundEnabled && !muted) {
        setAzanPlaying(true);
        playAzanSound(() => {
          setAzanPlaying(false);
        });
      }
    },
    [location.label, muted, soundEnabled]
  );

  // Automatic notification watcher for every Waqt
  useEffect(() => {
    const dateKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    for (const waqt of schedule.waqts) {
      if (waqt.time24 === currentHHMM && now.getSeconds() <= 2) {
        const key = `${dateKey}:${waqt.id}:${waqt.time24}`;
        if (lastTriggeredKeyRef.current !== key) {
          lastTriggeredKeyRef.current = key;
          triggerPrayerAlert(waqt, false);
        }
        break;
      }
    }
  }, [now, schedule.waqts, triggerPrayerAlert]);

  const handleRequestNotifications = async () => {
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
                onClick={() => {
                  stopAzanSound();
                  setAzanPlaying(false);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-[#ffe066] cursor-pointer"
              >
                আজান বন্ধ করুন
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

      {/* Notification & Azan Sound Controls (Sound OFF by default) */}
      <section className="bg-white border border-[#003B24]/15 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Azan Sound ON / OFF (Default OFF) */}
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-[#008A2E] text-white hover:bg-[#003B24]'
                : 'bg-[#EAF7E8] text-[#003B24] border border-[#003B24]/15 hover:bg-[#d5efd1]'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            )}
            <span>আজানের সাউন্ড: {soundEnabled ? 'ON' : 'OFF'}</span>
          </button>

          {/* Instant Mute Toggle */}
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              muted
                ? 'bg-[#FFD43B] text-[#003B24] border-[#FFD43B]'
                : 'bg-white text-[#003B24] border-[#003B24]/20 hover:bg-[#EAF7E8]'
            }`}
          >
            {muted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{muted ? 'Muted (মিউট)' : 'Mute'}</span>
          </button>

          {/* Browser Notification Permission Button */}
          {browserNotifPermission !== 'unsupported' ? (
            <button
              type="button"
              onClick={handleRequestNotifications}
              disabled={browserNotifPermission === 'granted'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                browserNotifPermission === 'granted'
                  ? 'bg-[#EAF7E8] text-[#008A2E] border-[#008A2E]/30'
                  : 'bg-white text-[#003B24] border-[#003B24]/20 hover:bg-[#EAF7E8]'
              }`}
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              <span>
                {browserNotifPermission === 'granted'
                  ? 'নোটিফিকেশন চালু আছে'
                  : 'নোটিফিকেশন চালু করুন'}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => triggerPrayerAlert(schedule.nextWaqt, true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#003B24]/20 bg-white text-xs sm:text-sm font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            <BellRing className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
            <span>টেস্ট নোটিফিকেশন</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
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
