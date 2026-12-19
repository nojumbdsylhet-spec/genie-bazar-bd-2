import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playGameOverFx,
  playMoveFx,
  playScoreFx,
  playWinFx,
} from '../../../lib/gameAudio.ts';

interface GameProps {
  muted: boolean;
  bestScore: number;
  locked?: boolean;
  onGameStart: () => void;
  onGameEnd: (score: number, durationSeconds: number, completed: boolean) => void;
}

const GROUND_Y = 340;

export function PerfectLandingGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [status, setStatus] = useState<'idle' | 'playing' | 'landed' | 'crashed'>('idle');
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [feedback, setFeedback] = useState('');

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const stateRef = useRef<{
    planeX: number;
    planeY: number;
    vx: number;
    vy: number;
    pitch: number;
    throttle: number;
    wind: number;
    runwayStart: number;
    runwayWidth: number;
    score: number;
    level: number;
    startTime: number;
    keys: { up: boolean; down: boolean; left: boolean; right: boolean };
  }>({
    planeX: 48,
    planeY: 95,
    vx: 2.3,
    vy: 0.4,
    pitch: 0,
    throttle: 0.55,
    wind: 0,
    runwayStart: 360,
    runwayWidth: 250,
    score: 0,
    level: 1,
    startTime: 0,
    keys: { up: false, down: false, left: false, right: false },
  });

  const setupApproach = useCallback((lvl: number, carryScore: number, startTime: number) => {
    const runwayWidth = Math.max(125, 250 - (lvl - 1) * 20);
    const runwayStart = 350 + Math.random() * (640 - 350 - runwayWidth);
    const wind = lvl > 1 ? ((Math.random() - 0.5) * 0.03 * lvl) : 0;

    stateRef.current = {
      planeX: 42,
      planeY: 75 + Math.random() * 45,
      vx: 2.1 + lvl * 0.15,
      vy: 0.25,
      pitch: 0.02,
      throttle: 0.55,
      wind,
      runwayStart,
      runwayWidth,
      score: carryScore,
      level: lvl,
      startTime,
      keys: { up: false, down: false, left: false, right: false },
    };
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (locked && status === 'playing') {
      stopLoop();
      setStatus('idle');
    }
  }, [locked, status, stopLoop]);

  const startNewFlight = () => {
    if (lockedRef.current) return;
    setScore(0);
    setLevel(1);
    setFeedback('');
    setupApproach(1, 0, Date.now());
    setStatus('playing');
    playMoveFx(mutedRef.current);
    onGameStart();
  };

  const nextRunway = () => {
    if (lockedRef.current) return;
    const nextLvl = stateRef.current.level + 1;
    setLevel(nextLvl);
    setFeedback('');
    setupApproach(nextLvl, stateRef.current.score, stateRef.current.startTime);
    setStatus('playing');
    playMoveFx(mutedRef.current);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
      if (k === 'arrowup' || k === 'w') stateRef.current.keys.up = true;
      if (k === 'arrowdown' || k === 's') stateRef.current.keys.down = true;
      if (k === 'arrowleft' || k === 'a') stateRef.current.keys.left = true;
      if (k === 'arrowright' || k === 'd') stateRef.current.keys.right = true;
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') stateRef.current.keys.up = false;
      if (k === 'arrowdown' || k === 's') stateRef.current.keys.down = false;
      if (k === 'arrowleft' || k === 'a') stateRef.current.keys.left = false;
      if (k === 'arrowright' || k === 'd') stateRef.current.keys.right = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const st = stateRef.current;

      // Realistic daytime-to-horizon sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, '#0C4A6E');
      sky.addColorStop(0.55, '#0284C7');
      sky.addColorStop(0.9, '#7DD3FC');
      sky.addColorStop(1, '#FDE68A');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, canvas.width, GROUND_Y);

      // Soft sun glow
      const sun = ctx.createRadialGradient(540, 88, 12, 540, 88, 95);
      sun.addColorStop(0, 'rgba(255,251,235,0.92)');
      sun.addColorStop(0.4, 'rgba(253,224,71,0.35)');
      sun.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(540, 88, 95, 0, Math.PI * 2);
      ctx.fill();

      // Fluffy Clouds
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(150, 88, 22, 0, Math.PI * 2);
      ctx.arc(176, 82, 28, 0, Math.PI * 2);
      ctx.arc(204, 90, 20, 0, Math.PI * 2);
      ctx.arc(440, 68, 20, 0, Math.PI * 2);
      ctx.arc(466, 66, 26, 0, Math.PI * 2);
      ctx.arc(492, 72, 18, 0, Math.PI * 2);
      ctx.fill();

      // Layered distant mountain ranges with atmospheric haze
      ctx.fillStyle = 'rgba(15, 76, 117, 0.36)';
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(90, GROUND_Y - 58);
      ctx.lineTo(190, GROUND_Y - 22);
      ctx.lineTo(310, GROUND_Y - 76);
      ctx.lineTo(430, GROUND_Y - 34);
      ctx.lineTo(540, GROUND_Y - 64);
      ctx.lineTo(680, GROUND_Y - 28);
      ctx.lineTo(680, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(20, 83, 45, 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(120, GROUND_Y - 26);
      ctx.lineTo(250, GROUND_Y - 12);
      ctx.lineTo(360, GROUND_Y - 32);
      ctx.lineTo(500, GROUND_Y - 18);
      ctx.lineTo(680, GROUND_Y - 24);
      ctx.lineTo(680, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Coastal meadow terrain
      const ground = ctx.createLinearGradient(0, GROUND_Y, 0, canvas.height);
      ground.addColorStop(0, '#4D7C0F');
      ground.addColorStop(1, '#2D4710');
      ctx.fillStyle = ground;
      ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);

      // Subtle grass horizon shadow strip
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, GROUND_Y, canvas.width, 5);

      // Airport Runway
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(st.runwayStart, GROUND_Y - 4, st.runwayWidth, 18);
      ctx.fillStyle = '#FFFFFF';
      for (let x = st.runwayStart + 12; x < st.runwayStart + st.runwayWidth - 16; x += 26) {
        ctx.fillRect(x, GROUND_Y + 3, 14, 3);
      }

      // Target touchdown zone + pulsing PAPI glide-slope approach lights
      const targetCenter = st.runwayStart + st.runwayWidth * 0.35;
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(targetCenter - 22, GROUND_Y - 6, 44, 6);
      const gentleNow = st.vy <= 1.75;
      for (let i = 0; i < 4; i++) {
        const lx = st.runwayStart + 10 + i * 9;
        const isWhite = gentleNow ? i < 2 : i < 1;
        ctx.fillStyle = isWhite ? '#F8FAFC' : '#EF4444';
        ctx.beginPath();
        ctx.arc(lx, GROUND_Y - 10, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Control Tower with rotating beacon glow
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(st.runwayStart + st.runwayWidth - 22, GROUND_Y - 50, 14, 46);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(st.runwayStart + st.runwayWidth - 26, GROUND_Y - 58, 22, 10);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(st.runwayStart + st.runwayWidth - 24, GROUND_Y - 56, 18, 6);
      const beaconPulse = 0.4 + 0.5 * Math.abs(Math.sin(Date.now() * 0.004));
      ctx.fillStyle = `rgba(248, 113, 113, ${beaconPulse})`;
      ctx.beginPath();
      ctx.arc(st.runwayStart + st.runwayWidth - 15, GROUND_Y - 62, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Dynamic aircraft ground shadow scaling with altitude
      const altRatio = Math.max(0.2, 1 - (GROUND_Y - st.planeY) / GROUND_Y);
      ctx.fillStyle = `rgba(0,0,0,${(0.32 * altRatio).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(st.planeX, GROUND_Y + 3, 22 * altRatio, 4 * altRatio, 0, 0, Math.PI * 2);
      ctx.fill();

      // Aircraft with contrail wake
      ctx.save();
      ctx.translate(st.planeX, st.planeY);
      ctx.rotate(st.pitch);

      const wake = ctx.createLinearGradient(-72, 0, -18, 0);
      wake.addColorStop(0, 'rgba(255,255,255,0)');
      wake.addColorStop(1, 'rgba(255,255,255,0.62)');
      ctx.fillStyle = wake;
      ctx.fillRect(-72, -1.5, 54, 3);

      // Fuselage
      const fuse = ctx.createLinearGradient(0, -7, 0, 7);
      fuse.addColorStop(0, '#FFFFFF');
      fuse.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = fuse;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Airline Tail fin
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.moveTo(-18, -2);
      ctx.lineTo(-24, -14);
      ctx.lineTo(-10, -4);
      ctx.closePath();
      ctx.fill();
      // Wing & amber safety stripe
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(-6, 1, 14, 4);
      // Cockpit window
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(12, -2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Landing gear
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, 6);
      ctx.lineTo(10, 12);
      ctx.moveTo(-8, 6);
      ctx.lineTo(-10, 12);
      ctx.stroke();

      ctx.restore();

      // Aviation Cockpit Telemetry HUD
      ctx.fillStyle = 'rgba(12, 39, 66, 0.72)';
      ctx.fillRect(10, 10, 212, 54);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(10, 10, 212, 54);
      ctx.fillStyle = '#E0F2FE';
      ctx.font = 'bold 11px monospace';
      const alt = Math.max(0, Math.round((GROUND_Y - 12 - st.planeY) * 2));
      ctx.fillText(`ALT: ${alt} ft   SPD: ${Math.round(st.vx * 45)} kts`, 18, 29);
      ctx.fillText(
        `VS: ${st.vy.toFixed(1)}   WIND: ${st.wind >= 0 ? '+' : ''}${(st.wind * 100).toFixed(1)}`,
        18,
        49
      );
    };

    if (status !== 'playing') {
      draw();
      return;
    }

    const tick = () => {
      if (lockedRef.current) return;
      const st = stateRef.current;

      if (st.keys.up) st.pitch = Math.max(-0.38, st.pitch - 0.022);
      if (st.keys.down) st.pitch = Math.min(0.42, st.pitch + 0.022);
      if (st.keys.right) st.throttle = Math.min(1, st.throttle + 0.02);
      if (st.keys.left) st.throttle = Math.max(0.15, st.throttle - 0.02);

      // Flight physics
      st.vx += (1.3 + st.throttle * 2.2 - st.vx) * 0.05;
      const lift = st.vx * -st.pitch * 0.55;
      st.vy += 0.042 - lift * 0.08 + st.wind;
      st.vy = Math.max(-2.5, Math.min(4.2, st.vy));

      st.planeX += st.vx;
      st.planeY += st.vy;

      // Ceiling clamp
      if (st.planeY < 20) {
        st.planeY = 20;
        st.vy = Math.max(0, st.vy);
      }

      // Check touchdown or crash
      if (st.planeY >= GROUND_Y - 12) {
        st.planeY = GROUND_Y - 12;
        const onRunway =
          st.planeX >= st.runwayStart && st.planeX <= st.runwayStart + st.runwayWidth;
        const gentleDescent = st.vy <= 1.75;
        const levelPitch = Math.abs(st.pitch) <= 0.22;

        if (onRunway && gentleDescent && levelPitch) {
          const targetCenter = st.runwayStart + st.runwayWidth * 0.35;
          const dist = Math.abs(st.planeX - targetCenter);
          const bonus = Math.max(100, Math.round(300 - dist * 1.4 - st.vy * 40));
          st.score += bonus;
          setScore(st.score);
          setFeedback(`Perfect Touchdown! +${bonus} pts`);
          playWinFx(mutedRef.current);
          playScoreFx(mutedRef.current);
          setStatus('landed');
          const dur = Math.max(1, Math.round((Date.now() - st.startTime) / 1000));
          onGameEnd(st.score, dur, false);
          draw();
          return;
        }

        const reason = !onRunway
          ? 'Missed the runway!'
          : !gentleDescent
          ? 'Descent too steep — hard impact!'
          : 'Nose pitch too steep on touchdown!';
        setFeedback(reason);
        playGameOverFx(mutedRef.current);
        setStatus('crashed');
        const dur = Math.max(1, Math.round((Date.now() - st.startTime) / 1000));
        onGameEnd(st.score, dur, true);
        draw();
        return;
      }

      // Overshoot right edge
      if (st.planeX > canvas.width + 20) {
        setFeedback('Overshot the airport airspace!');
        playGameOverFx(mutedRef.current);
        setStatus('crashed');
        const dur = Math.max(1, Math.round((Date.now() - st.startTime) / 1000));
        onGameEnd(st.score, dur, true);
        return;
      }

      draw();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return stopLoop;
  }, [status, onGameEnd, stopLoop]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm font-mono-num">
          <span className="px-3 py-1 rounded-lg bg-sky-500/20 border border-sky-400/35 text-sky-100 font-bold">
            Score: {score}
          </span>
          <span className="px-3 py-1 rounded-lg bg-slate-700/80 border border-slate-500/35 text-slate-100">
            Approach #{level}
          </span>
          <span className="px-3 py-1 rounded-lg bg-amber-500/25 border border-amber-400/35 text-amber-100 font-semibold">
            Best: {Math.max(bestScore, score)}
          </span>
        </div>

        <button
          type="button"
          onClick={startNewFlight}
          disabled={locked}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{status === 'playing' ? 'Restart Flight' : 'Take Off'}</span>
        </button>
      </div>

      <div className="relative flex justify-center">
        <canvas
          ref={canvasRef}
          width={680}
          height={400}
          className="w-full max-w-[680px] aspect-[17/10] rounded-xl border-2 border-sky-400/35 shadow-lg bg-[#0C4A6E]"
        />

        {status !== 'playing' && !locked ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0C2742]/76 backdrop-blur-sm rounded-xl p-4">
            <div className="max-w-sm w-full rounded-2xl border border-sky-400/35 bg-[#0C2742]/92 p-5 sm:p-6 text-center text-white shadow-2xl gb-game-pop">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-sky-400/20 border border-sky-300/35 text-[10px] font-bold uppercase tracking-widest text-sky-300 mb-2">
                {status === 'landed'
                  ? 'Cleared Approach'
                  : status === 'crashed'
                  ? 'Flight Report'
                  : 'Flight Simulator'}
              </span>
              <p className="font-display text-2xl font-bold text-sky-200 mb-1.5">
                {status === 'landed'
                  ? `Runway ${level} Cleared!`
                  : status === 'crashed'
                  ? 'Rough Landing!'
                  : 'Perfect Landing: Plane Pilot'}
              </p>
              <p className="text-xs sm:text-sm text-slate-200/90 mb-5 leading-relaxed">
                {feedback ||
                  'Flare the nose gently before touching down inside the blue runway zone. Keep VS below 1.7 and watch the PAPI lights!'}
              </p>
              {status === 'landed' ? (
                <button
                  type="button"
                  onClick={nextRunway}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-300 text-slate-950 font-bold text-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-lg"
                >
                  Next Runway (Level {level + 1})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startNewFlight}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-300 text-slate-950 font-bold text-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-lg"
                >
                  {status === 'crashed' ? 'Fly Again' : 'Start Approach'}
                </button>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Flight Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2 select-none">
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.up = true)}
          onPointerUp={() => (stateRef.current.keys.up = false)}
          onPointerLeave={() => (stateRef.current.keys.up = false)}
          className="px-4 py-2.5 rounded-lg bg-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1 active:bg-sky-500 cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" /> Pitch Up (Flare)
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.down = true)}
          onPointerUp={() => (stateRef.current.keys.down = false)}
          onPointerLeave={() => (stateRef.current.keys.down = false)}
          className="px-4 py-2.5 rounded-lg bg-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1 active:bg-sky-500 cursor-pointer"
        >
          <ArrowDown className="w-4 h-4" /> Nose Down
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.left = true)}
          onPointerUp={() => (stateRef.current.keys.left = false)}
          onPointerLeave={() => (stateRef.current.keys.left = false)}
          className="px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs active:bg-amber-300 cursor-pointer"
        >
          Slow Down
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.right = true)}
          onPointerUp={() => (stateRef.current.keys.right = false)}
          onPointerLeave={() => (stateRef.current.keys.right = false)}
          className="px-4 py-2.5 rounded-lg bg-sky-500 text-slate-950 font-bold text-xs active:bg-sky-300 cursor-pointer"
        >
          Throttle +
        </button>
      </div>
    </div>
  );
}
