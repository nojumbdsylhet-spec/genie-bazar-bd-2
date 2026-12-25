import fs from 'node:fs';
import path from 'node:path';

/**
 * Idempotently injects GENIE BAZAR's native Automatic Adhan system into a
 * freshly generated Capacitor Android project during CI (or local builds).
 *
 * Accepts an optional Android root directory argument for isolated testing:
 *   node scripts/apply-android-adhan.mjs [androidDir]
 */
const ROOT = process.cwd();
const ANDROID_DIR = path.resolve(ROOT, process.argv[2] || 'android');
const APP_MAIN_DIR = path.join(ANDROID_DIR, 'app', 'src', 'main');
const JAVA_SRC_DIR = path.join(ROOT, 'android-native', 'adhan');
const JAVA_DEST_DIR = path.join(APP_MAIN_DIR, 'java', 'com', 'geniebazar', 'app', 'adhan');
const RAW_DEST_DIR = path.join(APP_MAIN_DIR, 'res', 'raw');
const AUDIO_SRC = path.join(ROOT, 'public', 'audio', 'adhan.mp3');
const MANIFEST_PATH = path.join(APP_MAIN_DIR, 'AndroidManifest.xml');
const MAIN_ACTIVITY_PATH = path.join(
  APP_MAIN_DIR,
  'java',
  'com',
  'geniebazar',
  'app',
  'MainActivity.java'
);

const REQUIRED_PERMISSIONS = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.WAKE_LOCK',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  'android.permission.VIBRATE',
];

const ADHAN_COMPONENTS_BLOCK = `        <!-- GENIE BAZAR Automatic Adhan Components -->
        <service
            android:name="com.geniebazar.app.adhan.AdhanPlaybackService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />

        <receiver
            android:name="com.geniebazar.app.adhan.AdhanAlarmReceiver"
            android:enabled="true"
            android:exported="false" />

        <receiver
            android:name="com.geniebazar.app.adhan.AdhanBootReceiver"
            android:enabled="true"
            android:exported="true"
            android:directBootAware="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.LOCKED_BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
                <action android:name="android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED" />
            </intent-filter>
        </receiver>
        <!-- End GENIE BAZAR Automatic Adhan Components -->`;

function assertExists(targetPath, label) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Missing ${label}: ${targetPath}`);
  }
}

function copyNativeJavaFiles() {
  assertExists(JAVA_SRC_DIR, 'native Adhan Java source directory');
  fs.mkdirSync(JAVA_DEST_DIR, { recursive: true });
  const files = fs.readdirSync(JAVA_SRC_DIR).filter((f) => f.endsWith('.java'));
  if (files.length === 0) {
    throw new Error(`No .java files found in ${JAVA_SRC_DIR}`);
  }
  for (const file of files) {
    fs.copyFileSync(path.join(JAVA_SRC_DIR, file), path.join(JAVA_DEST_DIR, file));
  }
  console.log(`Copied ${files.length} native Adhan Java files -> ${JAVA_DEST_DIR}`);
}

function copyAdhanAudio() {
  assertExists(AUDIO_SRC, 'bundled authentic Adhan audio (public/audio/adhan.mp3)');
  fs.mkdirSync(RAW_DEST_DIR, { recursive: true });
  const dest = path.join(RAW_DEST_DIR, 'adhan.mp3');
  fs.copyFileSync(AUDIO_SRC, dest);
  const size = fs.statSync(dest).size;
  console.log(`Copied adhan.mp3 (${Math.round(size / 1024)} KB) -> ${dest}`);
}

function patchAndroidManifest() {
  assertExists(MANIFEST_PATH, 'AndroidManifest.xml');
  let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');

  // 1. Add missing uses-permission entries right before </manifest>
  const missingPerms = REQUIRED_PERMISSIONS.filter(
    (perm) => !xml.includes(`android:name="${perm}"`)
  );
  if (missingPerms.length > 0) {
    const permLines = missingPerms
      .map((perm) => `    <uses-permission android:name="${perm}" />`)
      .join('\n');
    const manifestClose = xml.lastIndexOf('</manifest>');
    if (manifestClose === -1) {
      throw new Error('Could not find </manifest> in AndroidManifest.xml');
    }
    xml = `${xml.slice(0, manifestClose)}${permLines}\n${xml.slice(manifestClose)}`;
    console.log(`Added ${missingPerms.length} Android permissions to AndroidManifest.xml`);
  }

  // 2. Replace or insert Adhan service & receivers inside <application>
  const startMarker = '<!-- GENIE BAZAR Automatic Adhan Components -->';
  const endMarker = '<!-- End GENIE BAZAR Automatic Adhan Components -->';
  if (xml.includes(startMarker) && xml.includes(endMarker)) {
    const startIdx = xml.indexOf(startMarker);
    const endIdx = xml.indexOf(endMarker) + endMarker.length;
    xml = `${xml.slice(0, startIdx)}${ADHAN_COMPONENTS_BLOCK.trimStart()}${xml.slice(endIdx)}`;
  } else {
    const appClose = xml.lastIndexOf('</application>');
    if (appClose === -1) {
      throw new Error('Could not find </application> in AndroidManifest.xml');
    }
    xml = `${xml.slice(0, appClose)}\n${ADHAN_COMPONENTS_BLOCK}\n    ${xml.slice(appClose)}`;
  }

  fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
  console.log('Patched AndroidManifest.xml with AdhanPlaybackService, AdhanAlarmReceiver, and AdhanBootReceiver.');
}

function patchMainActivity() {
  assertExists(MAIN_ACTIVITY_PATH, 'MainActivity.java');
  const expectedContent = `package com.geniebazar.app;

import android.os.Bundle;
import com.geniebazar.app.adhan.AdhanPlugin;
import com.geniebazar.app.adhan.AdhanScheduler;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AdhanPlugin.class);
        super.onCreate(savedInstanceState);
        // Ensure Automatic Adhan (ON by default) is scheduled immediately on first install
        AdhanScheduler.ensureScheduledFromPrefs(this);
    }
}
`;

  const current = fs.readFileSync(MAIN_ACTIVITY_PATH, 'utf8');
  if (current === expectedContent) {
    console.log('MainActivity.java already configured for AdhanPlugin.');
    return;
  }

  fs.writeFileSync(MAIN_ACTIVITY_PATH, expectedContent, 'utf8');
  console.log('Patched MainActivity.java to register AdhanPlugin and initialize Adhan alarms.');
}

function main() {
  assertExists(APP_MAIN_DIR, 'Capacitor Android main directory');
  copyNativeJavaFiles();
  copyAdhanAudio();
  patchAndroidManifest();
  patchMainActivity();
  console.log('GENIE BAZAR native Android Adhan setup complete.');
}

main();
