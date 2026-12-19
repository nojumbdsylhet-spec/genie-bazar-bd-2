import { RotateCcw, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playGameOverFx,
  playMoveFx,
  playScoreFx,
} from '../../../lib/gameAudio.ts';

interface GameProps {
  muted: boolean;
  bestScore: number;
  locked?: boolean;
  onGameStart: () => void;
  onGameEnd: (score: number, durationSeconds: number, completed: boolean) => void;
}

interface Vec {
  x: number;
  y: number;
}

interface Orb {
  x: number;
  y: number;
  r: number;
  val: number;
  color: string;
}

interface RivalWorm {
  segments: Vec[];
  angle: number;
  speed: number;
  color: string;
  targetAngle: number;
  aiTimer: number;
}

const WORLD_SIZE = 1600;
const ORB_COLORS = ['#FFD43B', '#4ADE80', '#38BDF8', '#FB7185', '#A78BFA'];
const RIVAL_COLORS = ['#F97316', '#38BDF8', '#EC4899', '#A855F7', '#FACC15'];

function createOrb(x?: number, y?: number, val = 2): Orb {
  return {
    x: x ?? 60 + Math.random() * (WORLD_SIZE - 120),
    y: y ?? 60 + Math.random() * (WORLD_SIZE - 120),
    r: val > 3 ? 8 : 5,
    val,
    color: ORB_COLORS[Math.floor(Math.random() * ORB_COLORS.length)],
  };
}

function createRival(avoidX: number, avoidY: number, colorIdx: number): RivalWorm {
  let x = 200 + Math.random() * (WORLD_SIZE - 400);
  let y = 200 + Math.random() * (WORLD_SIZE - 400);
  if (Math.hypot(x - avoidX, y - avoidY) < 260) {
    x = (x + 600) % (WORLD_SIZE - 200) + 100;
    y = (y + 600) % (WORLD_SIZE - 200) + 100;
  }
  const angle = Math.random() * Math.PI * 2;
  const len = 14 + Math.floor(Math.random() * 14);
  const segments: Vec[] = [];
  for (let i = 0; i < len; i++) {
    segments.push({
      x: x - Math.cos(angle) * i * 7,
      y: y - Math.sin(angle) * i * 7,
    });
  }
  return {
    segments,
    angle,
    speed: 2.2 + Math.random() * 0.5,
    color: RIVAL_COLORS[colorIdx % RIVAL_COLORS.length],
    targetAngle: angle,
    aiTimer: 20 + Math.floor(Math.random() * 40),
  };
}

export function SnakeIoGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(10);
  const [rivalsDefeated, setRivalsDefeated] = useState(0);
  const [boosting, setBoosting] = useState(false);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const stateRef = useRef<{
    player: Vec[];
    angle: number;
    targetAngle: number;
    boost: boolean;
    mass: number;
    orbs: Orb[];
    rivals: RivalWorm[];
    startTime: number;
    kills: number;
    keys: { left: boolean; right: boolean; up: boolean; down: boolean };
  }>({
    player: [],
    angle: 0,
    targetAngle: 0,
    boost: false,
    mass: 10,
    orbs: [],
    rivals: [],
    startTime: 0,
    kills: 0,
    keys: { left: false, right: false, up: false, down: false },
  });

  const initWorld = useCallback(() => {
    const startX = WORLD_SIZE / 2;
    const startY = WORLD_SIZE / 2;
    const segs: Vec[] = [];
    for (let i = 0; i < 16; i++) {
      segs.push({ x: startX - i * 7, y: startY });
    }
    const orbs: Orb[] = [];
    for (let i = 0; i < 140; i++) orbs.push(createOrb());
    const rivals: RivalWorm[] = [];
    for (let i = 0; i < 5; i++) rivals.push(createRival(startX, startY, i));

    stateRef.current = {
      player: segs,
      angle: 0,
      targetAngle: 0,
      boost: false,
      mass: 10,
      orbs,
      rivals,
      startTime: Date.now(),
      kills: 0,
      keys: { left: false, right: false, up: false, down: false },
    };
    setScore(10);
    setRivalsDefeated(0);
    setBoosting(false);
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

  const startGame = () => {
    if (lockedRef.current) return;
    initWorld();
    setStatus('playing');
    playMoveFx(mutedRef.current);
    onGameStart();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (k === 'arrowleft' || k === 'a') stateRef.current.keys.left = true;
      if (k === 'arrowright' || k === 'd') stateRef.current.keys.right = true;
      if (k === 'arrowup' || k === 'w') stateRef.current.keys.up = true;
      if (k === 'arrowdown' || k === 's') stateRef.current.keys.down = true;
      if (k === ' ') {
        stateRef.current.boost = true;
        setBoosting(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') stateRef.current.keys.left = false;
      if (k === 'arrowright' || k === 'd') stateRef.current.keys.right = false;
      if (k === 'arrowup' || k === 'w') stateRef.current.keys.up = false;
      if (k === 'arrowdown' || k === 's') stateRef.current.keys.down = false;
      if (k === ' ') {
        stateRef.current.boost = false;
        setBoosting(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawStatic = () => {
      const bg = ctx.createRadialGradient(
        canvas.width / 2,
        canvas.height / 2,
        40,
        canvas.width / 2,
        canvas.height / 2,
        canvas.width * 0.7
      );
      bg.addColorStop(0, '#131d3d');
      bg.addColorStop(1, '#090e21');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(56,189,248,0.09)';
      for (let x = 0; x < canvas.width; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
    };

    if (status !== 'playing') {
      drawStatic();
      return;
    }

    const tick = () => {
      if (lockedRef.current) return;
      const st = stateRef.current;
      const head = st.player[0];
      if (!head) return;

      // Keyboard steering overrides targetAngle if pressed
      let kx = 0;
      let ky = 0;
      if (st.keys.left) kx -= 1;
      if (st.keys.right) kx += 1;
      if (st.keys.up) ky -= 1;
      if (st.keys.down) ky += 1;
      if (kx !== 0 || ky !== 0) {
        st.targetAngle = Math.atan2(ky, kx);
      }

      // Smooth angular turn
      let diff = st.targetAngle - st.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      st.angle += Math.max(-0.14, Math.min(0.14, diff));

      const canBoost = st.boost && st.mass > 16;
      const speed = canBoost ? 4.6 : 2.7;
      if (canBoost && Math.random() < 0.16) {
        st.mass = Math.max(12, st.mass - 0.5);
        setScore(Math.floor(st.mass));
      }

      const nextHead = {
        x: head.x + Math.cos(st.angle) * speed,
        y: head.y + Math.sin(st.angle) * speed,
      };

      // Arena wall check
      if (
        nextHead.x < 18 ||
        nextHead.x > WORLD_SIZE - 18 ||
        nextHead.y < 18 ||
        nextHead.y > WORLD_SIZE - 18
      ) {
        playGameOverFx(mutedRef.current);
        setStatus('over');
        const dur = Math.max(1, Math.round((Date.now() - st.startTime) / 1000));
        onGameEnd(Math.floor(st.mass), dur, true);
        return;
      }

      const desiredSegs = Math.min(180, Math.max(12, Math.floor(12 + st.mass * 0.45)));
      st.player.unshift(nextHead);
      while (st.player.length > desiredSegs) st.player.pop();

      // Collect orbs
      for (let i = st.orbs.length - 1; i >= 0; i--) {
        const orb = st.orbs[i];
        if (Math.hypot(nextHead.x - orb.x, nextHead.y - orb.y) < 18 + orb.r) {
          st.mass += orb.val;
          setScore(Math.floor(st.mass));
          playScoreFx(mutedRef.current);
          st.orbs.splice(i, 1);
          st.orbs.push(createOrb());
        }
      }

      // Move rivals & handle worm collisions
      for (let rIdx = 0; rIdx < st.rivals.length; rIdx++) {
        const rival = st.rivals[rIdx];
        rival.aiTimer -= 1;
        const rHead = rival.segments[0];
        if (
          rHead.x < 120 ||
          rHead.x > WORLD_SIZE - 120 ||
          rHead.y < 120 ||
          rHead.y > WORLD_SIZE - 120
        ) {
          rival.targetAngle = Math.atan2(WORLD_SIZE / 2 - rHead.y, WORLD_SIZE / 2 - rHead.x);
        } else if (rival.aiTimer <= 0) {
          rival.targetAngle = rival.angle + (Math.random() - 0.5) * 1.6;
          rival.aiTimer = 25 + Math.floor(Math.random() * 45);
        }

        let rDiff = rival.targetAngle - rival.angle;
        while (rDiff > Math.PI) rDiff -= Math.PI * 2;
        while (rDiff < -Math.PI) rDiff += Math.PI * 2;
        rival.angle += Math.max(-0.09, Math.min(0.09, rDiff));

        const rNext = {
          x: rHead.x + Math.cos(rival.angle) * rival.speed,
          y: rHead.y + Math.sin(rival.angle) * rival.speed,
        };
        rival.segments.unshift(rNext);
        rival.segments.pop();

        // Check if rival head hits player body -> rival explodes into orbs!
        let rivalCrashed = false;
        for (let p = 1; p < st.player.length; p++) {
          if (Math.hypot(rNext.x - st.player[p].x, rNext.y - st.player[p].y) < 15) {
            rivalCrashed = true;
            break;
          }
        }
        if (rivalCrashed) {
          for (let s = 0; s < rival.segments.length; s += 2) {
            st.orbs.push(createOrb(rival.segments[s].x, rival.segments[s].y, 6));
          }
          st.kills += 1;
          setRivalsDefeated(st.kills);
          st.rivals[rIdx] = createRival(nextHead.x, nextHead.y, rIdx);
          playScoreFx(mutedRef.current);
          continue;
        }

        // Check if player head hits rival segments -> Game Over
        for (let s = 0; s < rival.segments.length; s++) {
          if (Math.hypot(nextHead.x - rival.segments[s].x, nextHead.y - rival.segments[s].y) < 14) {
            playGameOverFx(mutedRef.current);
            setStatus('over');
            const dur = Math.max(1, Math.round((Date.now() - st.startTime) / 1000));
            onGameEnd(Math.floor(st.mass), dur, true);
            return;
          }
        }
      }

      // Render world around camera
      const camX = nextHead.x - canvas.width / 2;
      const camY = nextHead.y - canvas.height / 2;

      // Deep space neon arena background with subtle radial vignette
      const arenaBg = ctx.createRadialGradient(
        canvas.width / 2,
        canvas.height / 2,
        60,
        canvas.width / 2,
        canvas.height / 2,
        canvas.width * 0.72
      );
      arenaBg.addColorStop(0, '#0F1B3A');
      arenaBg.addColorStop(1, '#050A18');
      ctx.fillStyle = arenaBg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(-camX, -camY);

      // Neon Arena Grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
      ctx.lineWidth = 1;
      const startGx = Math.max(0, Math.floor(camX / 48) * 48);
      const endGx = Math.min(WORLD_SIZE, camX + canvas.width + 48);
      const startGy = Math.max(0, Math.floor(camY / 48) * 48);
      const endGy = Math.min(WORLD_SIZE, camY + canvas.height + 48);
      for (let gx = startGx; gx <= endGx; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, startGy);
        ctx.lineTo(gx, endGy);
        ctx.stroke();
      }
      for (let gy = startGy; gy <= endGy; gy += 48) {
        ctx.beginPath();
        ctx.moveTo(startGx, gy);
        ctx.lineTo(endGx, gy);
        ctx.stroke();
      }

      // Luminous Arena Danger Border
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.lineWidth = 16;
      ctx.strokeRect(10, 10, WORLD_SIZE - 20, WORLD_SIZE - 20);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, WORLD_SIZE - 20, WORLD_SIZE - 20);

      // Orbs with subtle radial glow & specular highlight
      for (const orb of st.orbs) {
        if (
          orb.x < camX - 24 ||
          orb.x > camX + canvas.width + 24 ||
          orb.y < camY - 24 ||
          orb.y > camY + canvas.height + 24
        ) {
          continue;
        }
        ctx.fillStyle = orb.color;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.r + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(orb.x - orb.r * 0.28, orb.y - orb.r * 0.28, orb.r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rivals with smooth tapered tail & soft contact shadow
      for (const rival of st.rivals) {
        const len = rival.segments.length;
        for (let i = len - 1; i >= 0; i--) {
          const seg = rival.segments[i];
          const taper = i === 0 ? 11 : Math.max(5.5, 9.8 - (i / Math.max(1, len)) * 3.8);
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.beginPath();
          ctx.arc(seg.x + 2, seg.y + 3, taper, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = i === 0 ? '#F8FAFC' : i % 3 === 0 ? '#FFFFFF' : rival.color;
          ctx.globalAlpha = i % 3 === 0 && i !== 0 ? 0.8 : 1;
          ctx.beginPath();
          ctx.arc(seg.x, seg.y, taper, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // Player Worm with glowing cyan & electric boost aura
      const pLen = st.player.length;
      if (canBoost) {
        const boostGlow = ctx.createRadialGradient(
          nextHead.x,
          nextHead.y,
          4,
          nextHead.x,
          nextHead.y,
          36
        );
        boostGlow.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
        boostGlow.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = boostGlow;
        ctx.beginPath();
        ctx.arc(nextHead.x, nextHead.y, 36, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = pLen - 1; i >= 0; i--) {
        const seg = st.player[i];
        const taper = i === 0 ? 12 : Math.max(6, 10.5 - (i / Math.max(1, pLen)) * 4);
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.arc(seg.x + 2, seg.y + 3, taper, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          i === 0
            ? '#E0F2FE'
            : i % 3 === 0
            ? canBoost
              ? '#FEF08A'
              : '#22D3EE'
            : canBoost
            ? '#F59E0B'
            : '#2563EB';
        ctx.beginPath();
        ctx.arc(seg.x, seg.y, taper, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy expressive eyes on player head
      const ex1 = nextHead.x + Math.cos(st.angle - 0.5) * 6;
      const ey1 = nextHead.y + Math.sin(st.angle - 0.5) * 6;
      const ex2 = nextHead.x + Math.cos(st.angle + 0.5) * 6;
      const ey2 = nextHead.y + Math.sin(st.angle + 0.5) * 6;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex1, ey1, 3.3, 0, Math.PI * 2);
      ctx.arc(ex2, ey2, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex1 + Math.cos(st.angle) * 1.1, ey1 + Math.sin(st.angle) * 1.1, 1.8, 0, Math.PI * 2);
      ctx.arc(ex2 + Math.cos(st.angle) * 1.1, ey2 + Math.sin(st.angle) * 1.1, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Sleek Live Arena Mini-Map (top-right radar)
      const mapSize = 74;
      const mx = canvas.width - mapSize - 12;
      const my = 12;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.beginPath();
      ctx.roundRect(mx, my, mapSize, mapSize, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      for (const rival of st.rivals) {
        const rh = rival.segments[0];
        ctx.fillStyle = rival.color;
        ctx.beginPath();
        ctx.arc(mx + (rh.x / WORLD_SIZE) * mapSize, my + (rh.y / WORLD_SIZE) * mapSize, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#22D3EE';
      ctx.beginPath();
      ctx.arc(
        mx + (nextHead.x / WORLD_SIZE) * mapSize,
        my + (nextHead.y / WORLD_SIZE) * mapSize,
        3.2,
        0,
        Math.PI * 2
      );
      ctx.fill();

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return stopLoop;
  }, [status, onGameEnd, stopLoop]);

  const steerToCanvasPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || status !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left - rect.width / 2;
    const cy = clientY - rect.top - rect.height / 2;
    if (Math.hypot(cx, cy) > 8) {
      stateRef.current.targetAngle = Math.atan2(cy, cx);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm font-mono-num">
          <span className="px-3 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 font-bold">
            Mass: {score}
          </span>
          <span className="px-3 py-1 rounded-lg bg-rose-500/20 border border-rose-400/35 text-rose-200 font-semibold">
            Rivals Out: {rivalsDefeated}
          </span>
          <span className="px-3 py-1 rounded-lg bg-indigo-500/25 border border-indigo-400/35 text-indigo-100 font-semibold">
            Best: {Math.max(bestScore, score)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => {
              stateRef.current.boost = true;
              setBoosting(true);
            }}
            onPointerUp={() => {
              stateRef.current.boost = false;
              setBoosting(false);
            }}
            onPointerLeave={() => {
              stateRef.current.boost = false;
              setBoosting(false);
            }}
            disabled={status !== 'playing'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors disabled:opacity-45 ${
              boosting
                ? 'bg-cyan-300 text-slate-950'
                : 'bg-indigo-600 text-white hover:bg-indigo-500'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Hold Boost</span>
          </button>

          <button
            type="button"
            onClick={startGame}
            disabled={locked}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{status === 'playing' ? 'Restart' : 'Start Arena'}</span>
          </button>
        </div>
      </div>

      <div className="relative flex justify-center">
        <canvas
          ref={canvasRef}
          width={680}
          height={400}
          onPointerMove={(e) => steerToCanvasPoint(e.clientX, e.clientY)}
          onPointerDown={(e) => {
            steerToCanvasPoint(e.clientX, e.clientY);
            if (status === 'playing') {
              stateRef.current.boost = true;
              setBoosting(true);
            }
          }}
          onPointerUp={() => {
            stateRef.current.boost = false;
            setBoosting(false);
          }}
          className="w-full max-w-[680px] aspect-[17/10] rounded-xl border-2 border-cyan-400/35 shadow-lg shadow-cyan-950/50 touch-none bg-[#090E21] cursor-crosshair"
        />

        {status !== 'playing' && !locked ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#050A18]/78 backdrop-blur-sm rounded-xl p-4">
            <div className="max-w-sm w-full rounded-2xl border border-cyan-400/35 bg-[#0F1B3A]/92 p-5 sm:p-6 text-center text-white shadow-2xl gb-game-pop">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/35 text-[10px] font-bold uppercase tracking-widest text-cyan-300 mb-2">
                {status === 'over' ? 'Round Over' : 'Neon Battle Arena'}
              </span>
              <p className="font-display text-2xl font-bold text-cyan-200 mb-1.5">
                {status === 'over' ? 'Worm Crashed!' : 'Snake.io: Slither Worms'}
              </p>
              <p className="text-xs sm:text-sm text-slate-200/90 mb-5 leading-relaxed">
                {status === 'over'
                  ? `Final Mass: ${score.toLocaleString()} · Rivals Out: ${rivalsDefeated} · Best: ${Math.max(bestScore, score).toLocaleString()}`
                  : 'Move mouse, touch, or Arrow Keys to slither. Hold click or Space to turbo-boost and cut off rival worms!'}
              </p>
              <button
                type="button"
                onClick={startGame}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-bold text-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-lg shadow-cyan-950/50"
              >
                {status === 'over' ? 'Play Again' : 'Enter Arena'}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
