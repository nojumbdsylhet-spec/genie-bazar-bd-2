// Authentic full Adhan audio player (/audio/adhan.mp3 + /audio/adhan.ogg fallback)
// with volume control, instant stop, and safe Web Audio fallback only if media fails to load.

export interface PlayAzanOptions {
  volume?: number;
  onEnded?: () => void;
  onError?: (message: string) => void;
}

const ADHAN_SOURCES = ['/audio/adhan.mp3', '/audio/adhan.ogg'];

let activeAudio: HTMLAudioElement | null = null;
let activeSynthStopper: (() => void) | null = null;
let activeStopCallback: (() => void) | null = null;
let currentVolume = 0.9;

function clampVolume(vol: number | undefined): number {
  if (typeof vol !== 'number' || Number.isNaN(vol)) return currentVolume;
  return Math.max(0, Math.min(1, vol));
}

export function setAzanAudioVolume(volume: number): void {
  currentVolume = clampVolume(volume);
  if (activeAudio) {
    try {
      activeAudio.volume = currentVolume;
    } catch {
      // ignore volume error
    }
  }
}

export function isAzanPlaying(): boolean {
  return Boolean(activeAudio || activeSynthStopper);
}

export function stopAzanSound(): void {
  if (activeAudio) {
    const audio = activeAudio;
    activeAudio = null;
    audio.onended = null;
    audio.onerror = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // ignore stop error
    }
  }
  if (activeSynthStopper) {
    const stopSynth = activeSynthStopper;
    activeSynthStopper = null;
    stopSynth();
  }
  if (activeStopCallback) {
    const cb = activeStopCallback;
    activeStopCallback = null;
    cb();
  }
}

function playFallbackChime(volume: number, onEnded?: () => void): () => void {
  if (typeof window === 'undefined') {
    onEnded?.();
    return () => {};
  }
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) {
    onEnded?.();
    return () => {};
  }

  const ctx = new Ctx();
  let stopped = false;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.02, volume * 0.28), ctx.currentTime);
  master.connect(ctx.destination);

  const notes: Array<{ freq: number; delay: number; dur: number }> = [
    { freq: 293.66, delay: 0.0, dur: 0.65 },
    { freq: 311.13, delay: 0.68, dur: 0.45 },
    { freq: 369.99, delay: 1.16, dur: 0.85 },
    { freq: 392.0, delay: 2.08, dur: 0.95 },
    { freq: 369.99, delay: 3.1, dur: 0.55 },
    { freq: 311.13, delay: 3.7, dur: 0.55 },
    { freq: 293.66, delay: 4.3, dur: 1.1 },
  ];

  const oscs: OscillatorNode[] = [];
  const baseTime = ctx.currentTime + 0.04;
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, baseTime + n.delay);
    env.gain.setValueAtTime(0.0001, baseTime + n.delay);
    env.gain.exponentialRampToValueAtTime(0.45, baseTime + n.delay + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, baseTime + n.delay + n.dur);
    osc.connect(env);
    env.connect(master);
    osc.start(baseTime + n.delay);
    osc.stop(baseTime + n.delay + n.dur + 0.02);
    oscs.push(osc);
  }

  let endTimer = 0;
  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (endTimer) window.clearTimeout(endTimer);
    oscs.forEach((o) => {
      try {
        o.stop();
      } catch {
        // already stopped
      }
    });
    if (ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
    if (activeSynthStopper === cleanup) {
      activeSynthStopper = null;
    }
    activeStopCallback = null;
    onEnded?.();
  };

  activeSynthStopper = cleanup;
  endTimer = window.setTimeout(cleanup, 5800);
  return cleanup;
}

export function playAzanSound(
  onEndedOrOptions?: (() => void) | PlayAzanOptions
): () => void {
  const options: PlayAzanOptions =
    typeof onEndedOrOptions === 'function'
      ? { onEnded: onEndedOrOptions }
      : onEndedOrOptions || {};

  stopAzanSound();
  currentVolume = clampVolume(options.volume);

  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    options.onEnded?.();
    return () => {};
  }

  let cancelled = false;
  let sourceIdx = 0;

  const finish = () => {
    if (cancelled) return;
    cancelled = true;
    if (activeAudio) {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio = null;
    }
    activeStopCallback = null;
    options.onEnded?.();
  };

  const tryNextSource = () => {
    if (cancelled) return;
    if (sourceIdx >= ADHAN_SOURCES.length) {
      options.onError?.('Adhan audio file could not be loaded; playing soft reminder tone.');
      playFallbackChime(currentVolume, options.onEnded);
      return;
    }

    const src = ADHAN_SOURCES[sourceIdx++];
    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.volume = currentVolume;
    activeAudio = audio;
    activeStopCallback = () => {
      cancelled = true;
      options.onEnded?.();
    };

    audio.onended = () => {
      finish();
    };

    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      tryNextSource();
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err: unknown) => {
        if (cancelled) return;
        const name = (err as { name?: string } | null)?.name || '';
        if (name === 'NotAllowedError') {
          if (activeAudio === audio) activeAudio = null;
          activeStopCallback = null;
          options.onError?.(
            'Browser blocked automatic audio playback. Tap "টেস্ট আজান" once to allow audio in this browser.'
          );
          options.onEnded?.();
          return;
        }
        if (activeAudio === audio) activeAudio = null;
        tryNextSource();
      });
    }
  };

  tryNextSource();

  return () => {
    stopAzanSound();
  };
}
