import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Optional live website URL for the Android app shell.
 * When set (e.g. CAPACITOR_SERVER_URL=https://genie-bazar-bd.vercel.app),
 * the Android app loads the live GENIE BAZAR website directly so every
 * Supabase query, /api/* route, customer login, checkout, order tracking,
 * and Admin Dashboard feature works identically without CORS issues.
 *
 * Leave unset to package the local dist/ build inside the APK/AAB.
 */
const DEFAULT_LIVE_URL = 'https://genie-bazar-bd.vercel.app';
const liveServerUrl =
  process.env.CAPACITOR_SERVER_URL === 'local'
    ? ''
    : process.env.CAPACITOR_SERVER_URL?.trim() || DEFAULT_LIVE_URL;

const config: CapacitorConfig = {
  appId: 'com.geniebazar.app',
  appName: 'GENIE BAZAR',
  webDir: 'dist',
  ...(liveServerUrl
    ? {
        server: {
          url: liveServerUrl,
          cleartext: false,
          androidScheme: 'https',
          allowNavigation: [
            'genie-bazar-bd.vercel.app',
            '*.vercel.app',
          ],
        },
      }
    : {
        server: {
          androidScheme: 'https',
        },
      }),
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#FFFFFF',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#FFFFFF',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#003B24',
      overlaysWebView: false,
    },
  },
};

export default config;
