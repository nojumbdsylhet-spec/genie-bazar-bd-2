import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

let initialized = false;

/**
 * Returns true only when running inside the compiled Capacitor Android/iOS app.
 * On normal desktop & mobile browsers this is always false, leaving the
 * website 100% unchanged.
 */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Initializes native Android app lifecycle hooks:
 * - StatusBar color matching GENIE BAZAR forest green (#003B24)
 * - SplashScreen smooth hide after first frame
 * - Hardware Android back-button handling (closes modals/overlays or navigates back)
 */
const LIVE_BACKEND_ORIGIN = 'https://genie-bazar-bd.vercel.app';

export function initNativeAndroid(): void {
  if (initialized || !isNativeApp()) return;
  initialized = true;

  // Safety net: if a bundled build ever runs on localhost inside Android WebView,
  // route relative /api/* requests to the live HTTPS backend so JSON endpoints never return index.html.
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    const origFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof input === 'string' && input.startsWith('/api/')) {
        return origFetch(`${LIVE_BACKEND_ORIGIN}${input}`, init);
      }
      if (input instanceof URL && input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
        return origFetch(`${LIVE_BACKEND_ORIGIN}${input.pathname}${input.search}`, init);
      }
      return origFetch(input, init);
    };
  }

  void StatusBar.setBackgroundColor({ color: '#003B24' }).catch(() => {});
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {});

  // Hide splash cleanly after initial React render
  window.requestAnimationFrame(() => {
    window.setTimeout(() => {
      void SplashScreen.hide().catch(() => {});
    }, 180);
  });

  // Handle Android hardware back button safely without breaking in-app routing
  void CapApp.addListener('backButton', ({ canGoBack }) => {
    // Allow open modals/drawers listening for Escape to close first
    const escEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    const handledByModal = !window.dispatchEvent(escEvent);
    if (handledByModal) return;

    if (canGoBack || window.history.length > 1) {
      window.history.back();
      return;
    }

    // If user is on a nested view query/hash, navigate to home before exiting
    if (window.location.pathname !== '/' || window.location.search || window.location.hash) {
      window.location.assign('/');
      return;
    }

    void CapApp.exitApp();
  }).catch(() => {});
}

/**
 * Subscribes to online/offline connectivity changes on both Android (Capacitor Network)
 * and standard browsers (window online/offline events).
 */
export function subscribeConnectivity(onChange: (online: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => onChange(true);
  const handleOffline = () => onChange(false);

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  onChange(navigator.onLine);

  let removeNative: (() => void) | null = null;
  if (isNativeApp()) {
    void Network.getStatus()
      .then((status) => onChange(status.connected))
      .catch(() => {});

    void Network.addListener('networkStatusChange', (status) => {
      onChange(status.connected);
    })
      .then((handle) => {
        removeNative = () => {
          void handle.remove().catch(() => {});
        };
      })
      .catch(() => {});
  }

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    if (removeNative) removeNative();
  };
}

/**
 * Registers the lightweight static-asset service worker on web browsers.
 * Skipped inside Capacitor native WebView so bundled assets stay cleanly managed by Android.
 */
export function registerPwaServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (isNativeApp()) return;
  // Only register in production builds (avoid dev server caching issues)
  if (!import.meta.env.PROD) return;

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
