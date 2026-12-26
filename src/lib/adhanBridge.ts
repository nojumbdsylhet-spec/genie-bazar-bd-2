import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AsrSchool } from './prayerTimes.ts';

const ENABLED_STORAGE_KEY = 'geniebazar_auto_adhan_enabled_v1';
const VOLUME_STORAGE_KEY = 'geniebazar_auto_adhan_volume_v1';
const LAST_PLAYED_STORAGE_KEY = 'geniebazar_auto_adhan_last_played_v1';

export interface AdhanPermissions {
  notifications: boolean;
  exactAlarms: boolean;
  batteryOptimizationIgnored: boolean;
  sdkInt: number;
}

export interface AdhanNativeState {
  isNativeAndroid: boolean;
  pluginAvailable: boolean;
  enabled: boolean;
  volume: number;
  playing: boolean;
  playingLabel: string;
  nextSummary: string;
  lastScheduledAt: number;
  permissions: AdhanPermissions;
}

interface AdhanNativePlugin {
  getState(): Promise<Omit<AdhanNativeState, 'isNativeAndroid'>>;
  setEnabled(opts: { enabled: boolean }): Promise<Omit<AdhanNativeState, 'isNativeAndroid'>>;
  setVolume(opts: { volume: number }): Promise<Omit<AdhanNativeState, 'isNativeAndroid'>>;
  updateSchedule(opts: {
    lat: number;
    lng: number;
    locationLabel: string;
    school: AsrSchool;
    enabled?: boolean;
    volume?: number;
  }): Promise<Omit<AdhanNativeState, 'isNativeAndroid'>>;
  testAdhan(opts: {
    nameBn: string;
    nameEn: string;
    time12: string;
    locationLabel: string;
  }): Promise<Omit<AdhanNativeState, 'isNativeAndroid'>>;
  stopAdhan(): Promise<Omit<AdhanNativeState, 'isNativeAndroid'>>;
  getPermissions(): Promise<AdhanPermissions>;
  requestPermissions(): Promise<AdhanPermissions>;
  openExactAlarmSettings(): Promise<void>;
  openBatteryOptimizationSettings(): Promise<void>;
  openNotificationSettings(): Promise<void>;
  openAppDetailsSettings(): Promise<void>;
}

const NativeAdhan = registerPlugin<AdhanNativePlugin>('AdhanPlugin');

export function isNativeAndroidAdhan(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Automatic Adhan is ON by default for newly installed apps / first visit.
 */
export function readPersistedAdhanEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(ENABLED_STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function writePersistedAdhanEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ENABLED_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function readPersistedAdhanVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return 0.9;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return 0.9;
    return Math.max(0, Math.min(1, parsed));
  } catch {
    return 0.9;
  }
}

export function writePersistedAdhanVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(1, volume));
  try {
    window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
}

export function readLastPlayedAdhanKey(): string {
  try {
    return window.localStorage.getItem(LAST_PLAYED_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function writeLastPlayedAdhanKey(key: string): void {
  try {
    window.localStorage.setItem(LAST_PLAYED_STORAGE_KEY, key);
  } catch {
    // ignore storage errors
  }
}

function getWebNotificationGranted(): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  return Notification.permission === 'granted';
}

function buildWebFallbackState(pluginAvailable = false): AdhanNativeState {
  return {
    isNativeAndroid: isNativeAndroidAdhan(),
    pluginAvailable,
    enabled: readPersistedAdhanEnabled(),
    volume: readPersistedAdhanVolume(),
    playing: false,
    playingLabel: '',
    nextSummary: '',
    lastScheduledAt: 0,
    permissions: {
      notifications: getWebNotificationGranted(),
      exactAlarms: !isNativeAndroidAdhan(),
      batteryOptimizationIgnored: !isNativeAndroidAdhan(),
      sdkInt: 0,
    },
  };
}

export function countGrantedAdhanPermissions(perms: AdhanPermissions): number {
  return (
    (perms.notifications ? 1 : 0) +
    (perms.exactAlarms ? 1 : 0) +
    (perms.batteryOptimizationIgnored ? 1 : 0)
  );
}

export async function getAdhanState(): Promise<AdhanNativeState> {
  if (!isNativeAndroidAdhan()) {
    return buildWebFallbackState(false);
  }
  try {
    const res = await NativeAdhan.getState();
    writePersistedAdhanEnabled(res.enabled);
    writePersistedAdhanVolume(res.volume);
    return { ...res, isNativeAndroid: true, pluginAvailable: true };
  } catch {
    // Installed APK may predate the native AdhanPlugin build
    return buildWebFallbackState(false);
  }
}

export async function setNativeAdhanEnabled(enabled: boolean): Promise<AdhanNativeState> {
  writePersistedAdhanEnabled(enabled);
  if (!isNativeAndroidAdhan()) {
    return { ...buildWebFallbackState(false), enabled };
  }
  try {
    const res = await NativeAdhan.setEnabled({ enabled });
    return { ...res, isNativeAndroid: true, pluginAvailable: true };
  } catch {
    return { ...buildWebFallbackState(false), enabled };
  }
}

export async function setNativeAdhanVolume(volume: number): Promise<AdhanNativeState> {
  const clamped = Math.max(0, Math.min(1, volume));
  writePersistedAdhanVolume(clamped);
  if (!isNativeAndroidAdhan()) {
    return { ...buildWebFallbackState(false), volume: clamped };
  }
  try {
    const res = await NativeAdhan.setVolume({ volume: clamped });
    return { ...res, isNativeAndroid: true, pluginAvailable: true };
  } catch {
    return { ...buildWebFallbackState(false), volume: clamped };
  }
}

export async function syncNativeAdhanSchedule(opts: {
  lat: number;
  lng: number;
  locationLabel: string;
  school: AsrSchool;
  enabled: boolean;
  volume: number;
}): Promise<AdhanNativeState | null> {
  if (!isNativeAndroidAdhan()) return null;
  try {
    const res = await NativeAdhan.updateSchedule(opts);
    return { ...res, isNativeAndroid: true, pluginAvailable: true };
  } catch {
    return null;
  }
}

export async function startNativeTestAdhan(opts: {
  nameBn: string;
  nameEn: string;
  time12: string;
  locationLabel: string;
}): Promise<boolean> {
  if (!isNativeAndroidAdhan()) return false;
  try {
    await NativeAdhan.testAdhan(opts);
    return true;
  } catch {
    return false;
  }
}

export async function stopNativeAdhan(): Promise<boolean> {
  if (!isNativeAndroidAdhan()) return false;
  try {
    await NativeAdhan.stopAdhan();
    return true;
  } catch {
    return false;
  }
}

export async function refreshAdhanPermissions(): Promise<AdhanPermissions | null> {
  if (!isNativeAndroidAdhan()) return null;
  try {
    return await NativeAdhan.getPermissions();
  } catch {
    return null;
  }
}

export async function requestNativeAdhanPermissions(): Promise<AdhanPermissions | null> {
  if (!isNativeAndroidAdhan()) return null;
  try {
    return await NativeAdhan.requestPermissions();
  } catch {
    return null;
  }
}

export async function openAndroidExactAlarmSettings(): Promise<boolean> {
  if (!isNativeAndroidAdhan()) return false;
  try {
    await NativeAdhan.openExactAlarmSettings();
    return true;
  } catch {
    return false;
  }
}

export async function openAndroidBatterySettings(): Promise<boolean> {
  if (!isNativeAndroidAdhan()) return false;
  try {
    await NativeAdhan.openBatteryOptimizationSettings();
    return true;
  } catch {
    return false;
  }
}

export async function openAndroidNotificationSettings(): Promise<boolean> {
  if (!isNativeAndroidAdhan()) return false;
  try {
    await NativeAdhan.openNotificationSettings();
    return true;
  } catch {
    return false;
  }
}

export async function openAndroidAppDetailsSettings(): Promise<boolean> {
  if (!isNativeAndroidAdhan()) return false;
  try {
    await NativeAdhan.openAppDetailsSettings();
    return true;
  } catch {
    return false;
  }
}
