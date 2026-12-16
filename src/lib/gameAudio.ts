let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
  muted = false
): void {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // ignore audio block
  }
}

export function playScoreFx(muted = false): void {
  playTone(587.33, 0.07, 'triangle', 0.07, muted);
  window.setTimeout(() => playTone(880, 0.09, 'triangle', 0.06, muted), 55);
}

export function playMoveFx(muted = false): void {
  playTone(320, 0.04, 'sine', 0.04, muted);
}

export function playGameOverFx(muted = false): void {
  playTone(280, 0.14, 'sawtooth', 0.05, muted);
  window.setTimeout(() => playTone(190, 0.22, 'sawtooth', 0.05, muted), 130);
}

export function playWinFx(muted = false): void {
  playTone(523.25, 0.09, 'triangle', 0.07, muted);
  window.setTimeout(() => playTone(659.25, 0.09, 'triangle', 0.07, muted), 80);
  window.setTimeout(() => playTone(783.99, 0.16, 'triangle', 0.08, muted), 160);
}
