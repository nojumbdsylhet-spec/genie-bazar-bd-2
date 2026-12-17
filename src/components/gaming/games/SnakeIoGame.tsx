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
      ctx.fillStyle = '#041C12';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(234,247,232,0.06)';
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

      ctx.fillStyle = '#041C12';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(-camX, -camY);

      // Grid
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.08)';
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

      // Arena border
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, WORLD_SIZE - 20, WORLD_SIZE - 20);

      // Orbs with subtle radial glow
      for (const orb of st.orbs) {
        if (
          orb.x < camX - 20 ||
          orb.x > camX + canvas.width + 20 ||
          orb.y < camY - 20 ||
          orb.y > camY + canvas.height + 20
        ) {
          continue;
        }
        ctx.fillStyle = orb.color;
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.r + 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rivals with smooth tapered tail
      for (const rival of st.rivals) {
        const len = rival.segments.length;
        for (let i = len - 1; i >= 0; i--) {
          const seg = rival.segments[i];
          const taper = i === 0 ? 10.5 : Math.max(5.5, 9.5 - (i / Math.max(1, len)) * 3.5);
          ctx.fillStyle = i === 0 ? '#FFFFFF' : rival.color;
          ctx.beginPath();
          ctx.arc(seg.x, seg.y, taper, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Player Worm with glowing emerald & gold stripes
      const pLen = st.player.length;
      for (let i = pLen - 1; i >= 0; i--) {
        const seg = st.player[i];
        const taper = i === 0 ? 11.5 : Math.max(6, 10 - (i / Math.max(1, pLen)) * 3.8);
        ctx.fillStyle =
          i === 0
            ? '#FFD43B'
            : i % 3 === 0
            ? '#4ADE80'
            : canBoost
            ? '#FDE047'
            : '#008A2E';
        ctx.beginPath();
        ctx.arc(seg.x, seg.y, taper, 0, Math.PI * 2);
        ctx.fill();
      }

      // Eyes on player head
      const ex1 = nextHead.x + Math.cos(st.angle - 0.5) * 6;
      const ey1 = nextHead.y + Math.sin(st.angle - 0.5) * 6;
      const ex2 = nextHead.x + Math.cos(st.angle + 0.5) * 6;
      const ey2 = nextHead.y + Math.sin(st.angle + 0.5) * 6;
      ctx.fillStyle = '#003B24';
      ctx.beginPath();
      ctx.arc(ex1, ey1, 2.2, 0, Math.PI * 2);
      ctx.arc(ex2, ey2, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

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
        <div className="flex flex-wrap items-center gap-4 text-sm font-mono-num">
          <span className="px-3 py-1 rounded bg-[#EAF7E8] text-[#003B24] font-bold">
            Mass: {score}
          </span>
          <span className="px-3 py-1 rounded bg-[#EAF7E8] text-[#003B24]">
            Rivals Out: {rivalsDefeated}
          </span>
          <span className="px-3 py-1 rounded bg-[#FFD43B]/35 text-[#003B24] font-semibold">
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
                ? 'bg-[#FFD43B] text-[#003B24]'
                : 'bg-[#003B24] text-white hover:bg-[#008A2E]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Hold Boost</span>
          </button>

          <button
            type="button"
            onClick={startGame}
            disabled={locked}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] disabled:opacity-50 cursor-pointer"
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
          className="w-full max-w-[680px] aspect-[17/10] rounded-xl border-2 border-[#003B24]/20 touch-none bg-[#041C12] cursor-crosshair"
        />

        {status !== 'playing' && !locked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#003B24]/75 rounded-xl text-white p-4 text-center">
            <p className="font-display text-xl font-bold mb-1">
              {status === 'over' ? 'Worm Crashed!' : 'Snake.io: Slither Worms'}
            </p>
            <p className="text-xs text-white/80 mb-4 max-w-sm">
              {status === 'over'
                ? `Final Mass: ${score} · Rivals Eliminated: ${rivalsDefeated}`
                : 'Move mouse, touch, or Arrow Keys to slither. Hold click or Space to boost past rival worms!'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm hover:bg-[#ffe066] cursor-pointer"
            >
              {status === 'over' ? 'Play Again' : 'Enter Arena'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
