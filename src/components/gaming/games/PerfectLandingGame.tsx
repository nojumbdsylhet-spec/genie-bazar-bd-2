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

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, '#041C12');
      sky.addColorStop(1, '#0E4D31');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, canvas.width, GROUND_Y);

      // Clouds
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(150, 85, 24, 0, Math.PI * 2);
      ctx.arc(178, 82, 28, 0, Math.PI * 2);
      ctx.arc(460, 68, 22, 0, Math.PI * 2);
      ctx.arc(485, 70, 26, 0, Math.PI * 2);
      ctx.fill();

      // Terrain grass
      ctx.fillStyle = '#06311D';
      ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);

      // Airport Runway
      ctx.fillStyle = '#334155';
      ctx.fillRect(st.runwayStart, GROUND_Y - 4, st.runwayWidth, 16);
      ctx.fillStyle = '#FFD43B';
      for (let x = st.runwayStart + 12; x < st.runwayStart + st.runwayWidth - 16; x += 26) {
        ctx.fillRect(x, GROUND_Y + 2, 14, 3);
      }

      // Target touchdown zone
      const targetCenter = st.runwayStart + st.runwayWidth * 0.35;
      ctx.fillStyle = '#4ADE80';
      ctx.fillRect(targetCenter - 22, GROUND_Y - 6, 44, 6);

      // Control Tower
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(st.runwayStart + st.runwayWidth - 22, GROUND_Y - 50, 14, 46);
      ctx.fillStyle = '#FFD43B';
      ctx.fillRect(st.runwayStart + st.runwayWidth - 26, GROUND_Y - 58, 22, 10);

      // Aircraft
      ctx.save();
      ctx.translate(st.planeX, st.planeY);
      ctx.rotate(st.pitch);

      // Fuselage
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Tail fin
      ctx.fillStyle = '#008A2E';
      ctx.beginPath();
      ctx.moveTo(-18, -2);
      ctx.lineTo(-24, -14);
      ctx.lineTo(-10, -4);
      ctx.closePath();
      ctx.fill();
      // Wing & gold trim
      ctx.fillStyle = '#FFD43B';
      ctx.fillRect(-6, 1, 14, 4);
      // Cockpit window
      ctx.fillStyle = '#003B24';
      ctx.beginPath();
      ctx.arc(12, -2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Landing gear
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, 6);
      ctx.lineTo(10, 12);
      ctx.moveTo(-8, 6);
      ctx.lineTo(-10, 12);
      ctx.stroke();

      ctx.restore();

      // HUD telemetry
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(10, 10, 200, 56);
      ctx.fillStyle = '#EAF7E8';
      ctx.font = '11px monospace';
      const alt = Math.max(0, Math.round((GROUND_Y - 12 - st.planeY) * 2));
      ctx.fillText(`ALT: ${alt} ft   SPD: ${Math.round(st.vx * 45)} kts`, 18, 28);
      ctx.fillText(
        `DESCENT: ${st.vy.toFixed(1)}   WIND: ${st.wind >= 0 ? '+' : ''}${(st.wind * 100).toFixed(1)}`,
        18,
        48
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
          <span className="px-3 py-1 rounded bg-[#EAF7E8] text-[#003B24] font-bold">
            Score: {score}
          </span>
          <span className="px-3 py-1 rounded bg-[#EAF7E8] text-[#003B24]">
            Approach #{level}
          </span>
          <span className="px-3 py-1 rounded bg-[#FFD43B]/35 text-[#003B24] font-semibold">
            Best: {Math.max(bestScore, score)}
          </span>
        </div>

        <button
          type="button"
          onClick={startNewFlight}
          disabled={locked}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] disabled:opacity-50 cursor-pointer"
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
          className="w-full max-w-[680px] aspect-[17/10] rounded-xl border-2 border-[#003B24]/20 bg-[#041C12]"
        />

        {status !== 'playing' && !locked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#003B24]/80 rounded-xl text-white p-4 text-center">
            <p className="font-display text-xl font-bold mb-1">
              {status === 'landed'
                ? `Runway ${level} Cleared!`
                : status === 'crashed'
                ? 'Rough Landing!'
                : 'Perfect Landing: Plane Pilot'}
            </p>
            <p className="text-xs text-white/85 mb-4 max-w-sm">
              {feedback ||
                'Flare the nose up gently before touching down inside the green runway zone. Keep DESCENT below 1.7 for a Perfect Landing!'}
            </p>
            {status === 'landed' ? (
              <button
                type="button"
                onClick={nextRunway}
                className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm hover:bg-[#ffe066] cursor-pointer"
              >
                Next Runway (Level {level + 1})
              </button>
            ) : (
              <button
                type="button"
                onClick={startNewFlight}
                className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm hover:bg-[#ffe066] cursor-pointer"
              >
                {status === 'crashed' ? 'Fly Again' : 'Start Approach'}
              </button>
            )}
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
          className="px-4 py-2.5 rounded-lg bg-[#EAF7E8] text-[#003B24] font-semibold text-xs inline-flex items-center gap-1 active:bg-[#FFD43B] cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" /> Pitch Up (Flare)
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.down = true)}
          onPointerUp={() => (stateRef.current.keys.down = false)}
          onPointerLeave={() => (stateRef.current.keys.down = false)}
          className="px-4 py-2.5 rounded-lg bg-[#EAF7E8] text-[#003B24] font-semibold text-xs inline-flex items-center gap-1 active:bg-[#FFD43B] cursor-pointer"
        >
          <ArrowDown className="w-4 h-4" /> Nose Down
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.left = true)}
          onPointerUp={() => (stateRef.current.keys.left = false)}
          onPointerLeave={() => (stateRef.current.keys.left = false)}
          className="px-4 py-2.5 rounded-lg bg-[#003B24] text-white font-semibold text-xs active:bg-[#008A2E] cursor-pointer"
        >
          Slow Down
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.right = true)}
          onPointerUp={() => (stateRef.current.keys.right = false)}
          onPointerLeave={() => (stateRef.current.keys.right = false)}
          className="px-4 py-2.5 rounded-lg bg-[#008A2E] text-white font-semibold text-xs active:bg-[#003B24] cursor-pointer"
        >
          Throttle +
        </button>
      </div>
    </div>
  );
}
