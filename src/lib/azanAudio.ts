// Serene Hijaz-maqam melodic Azan synthesis via Web Audio API with instant stop/mute support

let activeStopper: (() => void) | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  return new Ctx();
}

export function stopAzanSound(): void {
  if (activeStopper) {
    activeStopper();
    activeStopper = null;
  }
}

export function playAzanSound(onEnded?: () => void): () => void {
  stopAzanSound();

  const ctx = getAudioContext();
  if (!ctx) {
    onEnded?.();
    return () => {};
  }

  let stopped = false;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.24, ctx.currentTime);
  master.connect(ctx.destination);

  const timers: number[] = [];
  const oscs: OscillatorNode[] = [];

  // Hijaz maqam cadence ("Allahu Akbar" meditative phrase)
  const notes: Array<{ freq: number; delay: number; dur: number }> = [
    { freq: 293.66, delay: 0.0, dur: 0.65 },   // D4
    { freq: 311.13, delay: 0.68, dur: 0.45 },  // Eb4
    { freq: 369.99, delay: 1.16, dur: 0.85 },  // F#4
    { freq: 392.0, delay: 2.08, dur: 0.95 },   // G4
    { freq: 369.99, delay: 3.1, dur: 0.55 },   // F#4
    { freq: 311.13, delay: 3.7, dur: 0.55 },   // Eb4
    { freq: 293.66, delay: 4.3, dur: 1.1 },    // D4
    // Repeat higher phrase
    { freq: 369.99, delay: 5.7, dur: 0.6 },   // F#4
    { freq: 392.0, delay: 6.35, dur: 0.5 },   // G4
    { freq: 440.0, delay: 6.9, dur: 1.0 },    // A4
    { freq: 392.0, delay: 7.95, dur: 0.6 },   // G4
    { freq: 369.99, delay: 8.6, dur: 0.6 },   // F#4
    { freq: 311.13, delay: 9.25, dur: 0.65 }, // Eb4
    { freq: 293.66, delay: 9.95, dur: 1.4 },  // D4
  ];

  const baseTime = ctx.currentTime + 0.04;
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, baseTime + n.delay);
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(n.freq * 2, baseTime + n.delay);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.18, baseTime + n.delay);

    env.gain.setValueAtTime(0.0001, baseTime + n.delay);
    env.gain.exponentialRampToValueAtTime(0.45, baseTime + n.delay + 0.09);
    env.gain.setValueAtTime(0.36, baseTime + n.delay + Math.max(0.12, n.dur - 0.16));
    env.gain.exponentialRampToValueAtTime(0.0001, baseTime + n.delay + n.dur);

    osc.connect(env);
    harm.connect(harmGain);
    harmGain.connect(env);
    env.connect(master);

    osc.start(baseTime + n.delay);
    osc.stop(baseTime + n.delay + n.dur + 0.02);
    harm.start(baseTime + n.delay);
    harm.stop(baseTime + n.delay + n.dur + 0.02);

    oscs.push(osc, harm);
  }

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    timers.forEach((id) => window.clearTimeout(id));
    try {
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
    } catch {
      // ignore gain ramp error
    }
    window.setTimeout(() => {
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
    }, 70);
    if (activeStopper === cleanup) {
      activeStopper = null;
    }
    onEnded?.();
  };

  activeStopper = cleanup;
  const endTimer = window.setTimeout(cleanup, 11600);
  timers.push(endTimer);

  return cleanup;
}
