export type PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type AsrSchool = 'hanafi' | 'shafi';

export interface PrayerWaqt {
  id: PrayerId;
  nameBn: string;
  nameEn: string;
  minutes: number;
  time24: string;
  formatted12: string;
}

export interface DailyPrayerSchedule {
  date: Date;
  waqts: PrayerWaqt[];
  sunriseFormatted: string;
  activeWaqt: PrayerId;
  nextWaqt: PrayerWaqt;
  secondsUntilNext: number;
}

export interface LocationPreset {
  name: string;
  lat: number;
  lng: number;
}

export const BANGLADESH_PRESETS: LocationPreset[] = [
  { name: 'ঢাকা (Dhaka)', lat: 23.8103, lng: 90.4125 },
  { name: 'সিলেট (Sylhet)', lat: 24.8949, lng: 91.8687 },
  { name: 'চট্টগ্রাম (Chattogram)', lat: 22.3569, lng: 91.7832 },
  { name: 'রাজশাহী (Rajshahi)', lat: 24.3745, lng: 88.6042 },
  { name: 'খুলনা (Khulna)', lat: 22.8456, lng: 89.5403 },
  { name: 'বরিশাল (Barishal)', lat: 22.701, lng: 90.3535 },
  { name: 'রংপুর (Rangpur)', lat: 25.7439, lng: 89.2752 },
  { name: 'ময়মনসিংহ (Mymensingh)', lat: 24.7471, lng: 90.4203 },
];

const dtr = (d: number) => (d * Math.PI) / 180;
const rtd = (r: number) => (r * 180) / Math.PI;
const dsin = (d: number) => Math.sin(dtr(d));
const dcos = (d: number) => Math.cos(dtr(d));
const dtan = (d: number) => Math.tan(dtr(d));
const darcsin = (x: number) => rtd(Math.asin(Math.max(-1, Math.min(1, x))));
const darccos = (x: number) => rtd(Math.acos(Math.max(-1, Math.min(1, x))));
const darctan2 = (y: number, x: number) => rtd(Math.atan2(y, x));
const darccot = (x: number) => rtd(Math.atan(1 / x));

const fix = (a: number, b: number) => {
  const res = a - b * Math.floor(a / b);
  return res < 0 ? res + b : res;
};
const fixAngle = (a: number) => fix(a, 360);
const fixHour = (a: number) => fix(a, 24);

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    B -
    1524.5
  );
}

function sunPosition(jd: number): { decl: number; eqt: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = darctan2(dcos(e) * dsin(L), dcos(L)) / 15;
  const eqt = q / 15 - fixHour(RA);
  const decl = darcsin(dsin(e) * dsin(L));
  return { decl, eqt };
}

function computePrayerHours(
  date: Date,
  lat: number,
  lng: number,
  school: AsrSchool = 'hanafi'
) {
  const timezone = -date.getTimezoneOffset() / 60;
  const jdBase =
    julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) -
    lng / (15 * 24);

  const dayPortion = (hours: number) => hours / 24;

  const midDayAt = (t: number) => {
    const { eqt } = sunPosition(jdBase + t);
    return fixHour(12 - eqt);
  };

  const sunAngleTimeAt = (angle: number, t: number, ccw: boolean) => {
    const { decl } = sunPosition(jdBase + t);
    const noon = midDayAt(t);
    const num = -dsin(angle) - dsin(lat) * dsin(decl);
    const den = dcos(lat) * dcos(decl);
    const ratio = den === 0 ? 0 : Math.max(-0.9999, Math.min(0.9999, num / den));
    const diff = (1 / 15) * darccos(ratio);
    return noon + (ccw ? -diff : diff);
  };

  const asrFactor = school === 'hanafi' ? 2 : 1;
  const asrTimeAt = (t: number) => {
    const { decl } = sunPosition(jdBase + t);
    const angle = -darccot(asrFactor + dtan(Math.abs(lat - decl)));
    return sunAngleTimeAt(angle, t, false);
  };

  // Iterative precision (Karachi / Islamic Foundation BD: Fajr 18°, Isha 18°)
  let fajr = sunAngleTimeAt(18, dayPortion(5), true);
  let sunrise = sunAngleTimeAt(0.833, dayPortion(6), true);
  let dhuhr = midDayAt(dayPortion(12));
  let asr = asrTimeAt(dayPortion(15));
  let maghrib = sunAngleTimeAt(0.833, dayPortion(18), false);
  let isha = sunAngleTimeAt(18, dayPortion(19), false);

  // Refine one pass
  fajr = sunAngleTimeAt(18, dayPortion(fajr), true);
  sunrise = sunAngleTimeAt(0.833, dayPortion(sunrise), true);
  dhuhr = midDayAt(dayPortion(dhuhr)) + 2 / 60; // 2m zawal precaution
  asr = asrTimeAt(dayPortion(asr));
  maghrib = sunAngleTimeAt(0.833, dayPortion(maghrib), false) + 2 / 60;
  isha = sunAngleTimeAt(18, dayPortion(isha), false);

  const tzAdjust = timezone - lng / 15;
  return {
    fajr: fixHour(fajr + tzAdjust),
    sunrise: fixHour(sunrise + tzAdjust),
    dhuhr: fixHour(dhuhr + tzAdjust),
    asr: fixHour(asr + tzAdjust),
    maghrib: fixHour(maghrib + tzAdjust),
    isha: fixHour(isha + tzAdjust),
  };
}

function hoursToMinutes(h: number): number {
  const total = Math.round(h * 60);
  return ((total % 1440) + 1440) % 1440;
}

export function formatMinutes12(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatMinutes24(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function calculatePrayerSchedule(
  now: Date,
  lat: number,
  lng: number,
  school: AsrSchool = 'hanafi'
): DailyPrayerSchedule {
  const h = computePrayerHours(now, lat, lng, school);

  const specs: Array<{ id: PrayerId; nameBn: string; nameEn: string; mins: number }> = [
    { id: 'fajr', nameBn: 'ফজর', nameEn: 'Fajr', mins: hoursToMinutes(h.fajr) },
    { id: 'dhuhr', nameBn: 'যোহর', nameEn: 'Dhuhr', mins: hoursToMinutes(h.dhuhr) },
    { id: 'asr', nameBn: 'আসর', nameEn: 'Asr', mins: hoursToMinutes(h.asr) },
    { id: 'maghrib', nameBn: 'মাগরিব', nameEn: 'Maghrib', mins: hoursToMinutes(h.maghrib) },
    { id: 'isha', nameBn: 'ইশা', nameEn: 'Isha', mins: hoursToMinutes(h.isha) },
  ];

  const waqts: PrayerWaqt[] = specs.map((s) => ({
    id: s.id,
    nameBn: s.nameBn,
    nameEn: s.nameEn,
    minutes: s.mins,
    time24: formatMinutes24(s.mins),
    formatted12: formatMinutes12(s.mins),
  }));

  const nowSecondsOfDay =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  let activeWaqt: PrayerId = 'isha';
  for (const w of waqts) {
    if (nowSecondsOfDay >= w.minutes * 60) {
      activeWaqt = w.id;
    }
  }

  let nextWaqt = waqts[0];
  let secondsUntilNext = 0;
  const foundNext = waqts.find((w) => w.minutes * 60 > nowSecondsOfDay);
  if (foundNext) {
    nextWaqt = foundNext;
    secondsUntilNext = foundNext.minutes * 60 - nowSecondsOfDay;
  } else {
    // Next prayer is tomorrow's Fajr
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowH = computePrayerHours(tomorrow, lat, lng, school);
    const tomorrowFajrMins = hoursToMinutes(tomorrowH.fajr);
    nextWaqt = {
      id: 'fajr',
      nameBn: 'ফজর',
      nameEn: 'Fajr',
      minutes: tomorrowFajrMins,
      time24: formatMinutes24(tomorrowFajrMins),
      formatted12: formatMinutes12(tomorrowFajrMins),
    };
    secondsUntilNext = 24 * 3600 - nowSecondsOfDay + tomorrowFajrMins * 60;
  }

  return {
    date: now,
    waqts,
    sunriseFormatted: formatMinutes12(hoursToMinutes(h.sunrise)),
    activeWaqt,
    nextWaqt,
    secondsUntilNext: Math.max(0, secondsUntilNext),
  };
}
