let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playTone(
  freq: number,
  duration = 0.08,
  type: OscillatorType = 'sine',
  volume = 0.08,
  muted = false,
  slideToFreq?: number
): void {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (typeof slideToFreq === 'number' && slideToFreq > 20) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
    }

    // Smooth micro-attack + exponential decay avoids harsh speaker pops
    const safeVol = Math.max(0.002, Math.min(0.18, volume));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(safeVol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.025, duration));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  } catch {
    // ignore audio block
  }
}

export function playScoreFx(muted = false): void {
  playTone(622.25, 0.08, 'triangle', 0.075, muted, 740);
  window.setTimeout(() => playTone(932.33, 0.12, 'sine', 0.07, muted), 50);
  window.setTimeout(() => playTone(1244.51, 0.14, 'sine', 0.04, muted), 95);
}

export function playComboFx(combo = 1, muted = false): void {
  const boost = Math.min(6, Math.max(0, combo - 1));
  const base = 523.25 * Math.pow(1.06, boost);
  playTone(base, 0.09, 'triangle', 0.07, muted, base * 1.15);
  window.setTimeout(() => playTone(base * 1.5, 0.12, 'sine', 0.06, muted), 55);
}

export function playMoveFx(muted = false): void {
  playTone(340, 0.045, 'triangle', 0.042, muted, 260);
}

export function playClickFx(muted = false): void {
  playTone(520, 0.035, 'sine', 0.045, muted, 640);
}

export function playStartFx(muted = false): void {
  playTone(392.0, 0.08, 'triangle', 0.065, muted);
  window.setTimeout(() => playTone(523.25, 0.09, 'triangle', 0.07, muted), 70);
  window.setTimeout(() => playTone(659.25, 0.16, 'sine', 0.075, muted), 140);
}

export function playPauseFx(muted = false): void {
  playTone(460, 0.07, 'sine', 0.055, muted, 340);
  window.setTimeout(() => playTone(320, 0.09, 'sine', 0.045, muted), 65);
}

export function playResumeFx(muted = false): void {
  playTone(330, 0.07, 'sine', 0.05, muted, 480);
  window.setTimeout(() => playTone(520, 0.09, 'triangle', 0.055, muted), 60);
}

export function playGameOverFx(muted = false): void {
  playTone(320, 0.16, 'sawtooth', 0.048, muted, 240);
  window.setTimeout(() => playTone(246.94, 0.18, 'sawtooth', 0.045, muted, 185), 115);
  window.setTimeout(() => playTone(164.81, 0.34, 'triangle', 0.06, muted, 110), 235);
}

export function playWinFx(muted = false): void {
  playTone(523.25, 0.11, 'triangle', 0.07, muted);
  window.setTimeout(() => playTone(659.25, 0.11, 'triangle', 0.072, muted), 75);
  window.setTimeout(() => playTone(783.99, 0.12, 'triangle', 0.075, muted), 150);
  window.setTimeout(() => {
    playTone(1046.5, 0.28, 'sine', 0.08, muted);
    playTone(783.99, 0.28, 'triangle', 0.04, muted);
  }, 230);
}
