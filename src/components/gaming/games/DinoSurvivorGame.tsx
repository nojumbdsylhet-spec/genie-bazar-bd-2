import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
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

interface Dino {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  size: number;
  kind: 'raptor' | 'trike' | 'trex';
}

interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Gem {
  x: number;
  y: number;
  val: number;
}

export function DinoSurvivorGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [hp, setHp] = useState(100);
  const [level, setLevel] = useState(1);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const stateRef = useRef<{
    px: number;
    py: number;
    hp: number;
    maxHp: number;
    xp: number;
    nextXp: number;
    level: number;
    score: number;
    fireCooldown: number;
    fireRate: number;
    multiShot: number;
    spawnTimer: number;
    invulnFrames: number;
    startTime: number;
    dinos: Dino[];
    bolts: Bolt[];
    gems: Gem[];
    keys: { up: boolean; down: boolean; left: boolean; right: boolean };
  }>({
    px: 340,
    py: 210,
    hp: 100,
    maxHp: 100,
    xp: 0,
    nextXp: 40,
    level: 1,
    score: 0,
    fireCooldown: 0,
    fireRate: 18,
    multiShot: 1,
    spawnTimer: 40,
    invulnFrames: 0,
    startTime: 0,
    dinos: [],
    bolts: [],
    gems: [],
    keys: { up: false, down: false, left: false, right: false },
  });

  const spawnDino = (lvl: number): Dino => {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * 680;
      y = -20;
    } else if (edge === 1) {
      x = 700;
      y = Math.random() * 420;
    } else if (edge === 2) {
      x = Math.random() * 680;
      y = 440;
    } else {
      x = -20;
      y = Math.random() * 420;
    }

    const roll = Math.random();
    if (lvl >= 3 && roll < 0.14) {
      return { x, y, hp: 5 + lvl, maxHp: 5 + lvl, speed: 1.05, size: 19, kind: 'trex' };
    }
    if (lvl >= 2 && roll < 0.38) {
      return { x, y, hp: 3 + Math.floor(lvl / 2), maxHp: 3 + Math.floor(lvl / 2), speed: 1.35, size: 15, kind: 'trike' };
    }
    return { x, y, hp: 1 + Math.floor(lvl / 3), maxHp: 1 + Math.floor(lvl / 3), speed: 1.7 + Math.min(0.9, lvl * 0.08), size: 12, kind: 'raptor' };
  };

  const resetArena = useCallback(() => {
    stateRef.current = {
      px: 340,
      py: 210,
      hp: 100,
      maxHp: 100,
      xp: 0,
      nextXp: 40,
      level: 1,
      score: 0,
      fireCooldown: 0,
      fireRate: 18,
      multiShot: 1,
      spawnTimer: 25,
      invulnFrames: 0,
      startTime: Date.now(),
      dinos: [spawnDino(1), spawnDino(1)],
      bolts: [],
      gems: [],
      keys: { up: false, down: false, left: false, right: false },
    };
    setScore(0);
    setHp(100);
    setLevel(1);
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
    resetArena();
    setStatus('playing');
    playMoveFx(mutedRef.current);
    onGameStart();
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

    const drawScene = () => {
      const st = stateRef.current;
      ctx.fillStyle = '#072418';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle arena tiles
      ctx.strokeStyle = 'rgba(74,222,128,0.06)';
      for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // XP Gems
      for (const gem of st.gems) {
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.moveTo(gem.x, gem.y - 6);
        ctx.lineTo(gem.x + 5, gem.y);
        ctx.lineTo(gem.x, gem.y + 6);
        ctx.lineTo(gem.x - 5, gem.y);
        ctx.closePath();
        ctx.fill();
      }

      // Plasma Bolts
      ctx.fillStyle = '#FFD43B';
      for (const b of st.bolts) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Dinosaurs
      for (const d of st.dinos) {
        ctx.fillStyle =
          d.kind === 'trex'
            ? '#EF4444'
            : d.kind === 'trike'
            ? '#F97316'
            : '#84CC16';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#003B24';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Eyes
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(d.x - 4, d.y - 3, 2.2, 0, Math.PI * 2);
        ctx.arc(d.x + 4, d.y - 3, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Survivor
      if (st.invulnFrames % 6 < 4) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(st.px, st.py, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    };

    if (status !== 'playing') {
      drawScene();
      return;
    }

    const tick = () => {
      if (lockedRef.current) return;
      const st = stateRef.current;

      // Player movement
      let dx = 0;
      let dy = 0;
      if (st.keys.left) dx -= 1;
      if (st.keys.right) dx += 1;
      if (st.keys.up) dy -= 1;
      if (st.keys.down) dy += 1;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        const spd = 3.1 + Math.min(1.2, (st.level - 1) * 0.15);
        st.px = Math.max(18, Math.min(canvas.width - 18, st.px + (dx / len) * spd));
        st.py = Math.max(18, Math.min(canvas.height - 18, st.py + (dy / len) * spd));
      }

      if (st.invulnFrames > 0) st.invulnFrames -= 1;

      // Auto-fire at nearest dino
      st.fireCooldown -= 1;
      if (st.fireCooldown <= 0 && st.dinos.length > 0) {
        let nearest = st.dinos[0];
        let bestDist = Math.hypot(nearest.x - st.px, nearest.y - st.py);
        for (let i = 1; i < st.dinos.length; i++) {
          const dist = Math.hypot(st.dinos[i].x - st.px, st.dinos[i].y - st.py);
          if (dist < bestDist) {
            bestDist = dist;
            nearest = st.dinos[i];
          }
        }
        const baseAngle = Math.atan2(nearest.y - st.py, nearest.x - st.px);
        const shots = st.multiShot;
        for (let s = 0; s < shots; s++) {
          const spread = shots === 1 ? 0 : (s - (shots - 1) / 2) * 0.22;
          const a = baseAngle + spread;
          st.bolts.push({
            x: st.px,
            y: st.py,
            vx: Math.cos(a) * 6.5,
            vy: Math.sin(a) * 6.5,
          });
        }
        st.fireCooldown = st.fireRate;
      }

      // Update bolts
      for (let i = st.bolts.length - 1; i >= 0; i--) {
        const b = st.bolts[i];
        b.x += b.vx;
        b.y += b.vy;
        if (b.x < -10 || b.x > canvas.width + 10 || b.y < -10 || b.y > canvas.height + 10) {
          st.bolts.splice(i, 1);
          continue;
        }
        for (let j = st.dinos.length - 1; j >= 0; j--) {
          const d = st.dinos[j];
          if (Math.hypot(b.x - d.x, b.y - d.y) < d.size + 4) {
            d.hp -= 1;
            st.bolts.splice(i, 1);
            if (d.hp <= 0) {
              st.gems.push({
                x: d.x,
                y: d.y,
                val: d.kind === 'trex' ? 20 : d.kind === 'trike' ? 12 : 8,
              });
              st.score += d.kind === 'trex' ? 40 : d.kind === 'trike' ? 20 : 10;
              setScore(st.score);
              st.dinos.splice(j, 1);
            }
            break;
          }
        }
      }

      // Collect XP gems
      for (let i = st.gems.length - 1; i >= 0; i--) {
        const g = st.gems[i];
        const dist = Math.hypot(g.x - st.px, g.y - st.py);
        if (dist < 65) {
          g.x += ((st.px - g.x) / Math.max(1, dist)) * 3.8;
          g.y += ((st.py - g.y) / Math.max(1, dist)) * 3.8;
        }
        if (dist < 18) {
          st.xp += g.val;
          st.score += 5;
          setScore(st.score);
          st.gems.splice(i, 1);
          playScoreFx(mutedRef.current);

          if (st.xp >= st.nextXp) {
            st.xp -= st.nextXp;
            st.nextXp = Math.round(st.nextXp * 1.35);
            st.level += 1;
            st.fireRate = Math.max(7, st.fireRate - 2);
            if (st.level % 2 === 0 && st.multiShot < 4) {
              st.multiShot += 1;
            }
            st.hp = Math.min(st.maxHp, st.hp + 20);
            setHp(st.hp);
            setLevel(st.level);
            playWinFx(mutedRef.current);
          }
        }
      }

      // Spawn dinosaurs
      st.spawnTimer -= 1;
      if (st.spawnTimer <= 0) {
        st.dinos.push(spawnDino(st.level));
        st.spawnTimer = Math.max(16, 48 - st.level * 4);
      }

      // Move dinosaurs & hit player
      for (const d of st.dinos) {
        const a = Math.atan2(st.py - d.y, st.px - d.x);
        d.x += Math.cos(a) * d.speed;
        d.y += Math.sin(a) * d.speed;

        if (
          st.invulnFrames === 0 &&
          Math.hypot(st.px - d.x, st.py - d.y) < d.size + 11
        ) {
          st.hp = Math.max(0, st.hp - (d.kind === 'trex' ? 25 : 15));
          st.invulnFrames = 32;
          setHp(st.hp);
          playGameOverFx(mutedRef.current);
          if (st.hp <= 0) {
            setStatus('over');
            const dur = Math.max(1, Math.round((Date.now() - st.startTime) / 1000));
            onGameEnd(st.score, dur, true);
            drawScene();
            return;
          }
        }
      }

      drawScene();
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
            Level: {level}
          </span>
          <span className="px-3 py-1 rounded bg-red-50 text-red-700 font-semibold">
            HP: {hp}%
          </span>
          <span className="px-3 py-1 rounded bg-[#FFD43B]/35 text-[#003B24] font-semibold">
            Best: {Math.max(bestScore, score)}
          </span>
        </div>

        <button
          type="button"
          onClick={startGame}
          disabled={locked}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] disabled:opacity-50 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{status === 'playing' ? 'Restart' : 'Start Survival'}</span>
        </button>
      </div>

      <div className="relative flex justify-center">
        <canvas
          ref={canvasRef}
          width={680}
          height={420}
          className="w-full max-w-[680px] aspect-[17/10] rounded-xl border-2 border-[#003B24]/20 bg-[#072418]"
        />

        {status !== 'playing' && !locked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#003B24]/80 rounded-xl text-white p-4 text-center">
            <p className="font-display text-xl font-bold mb-1">
              {status === 'over' ? 'Overrun by Dinosaurs!' : 'Dino Survivor'}
            </p>
            <p className="text-xs text-white/85 mb-4 max-w-sm">
              {status === 'over'
                ? `Final Score: ${score} · Reached Level ${level}`
                : 'Move around to dodge Raptors & T-Rex waves. Your blaster auto-fires—collect green XP gems to level up multi-shot!'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm hover:bg-[#ffe066] cursor-pointer"
            >
              {status === 'over' ? 'Survive Again' : 'Start Wave 1'}
            </button>
          </div>
        ) : null}
      </div>

      {/* Touch Directional Pad */}
      <div className="flex flex-col items-center gap-1.5 select-none">
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.up = true)}
          onPointerUp={() => (stateRef.current.keys.up = false)}
          onPointerLeave={() => (stateRef.current.keys.up = false)}
          className="w-12 h-10 rounded-lg bg-[#EAF7E8] text-[#003B24] flex items-center justify-center active:bg-[#FFD43B] cursor-pointer"
          aria-label="Move Up"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onPointerDown={() => (stateRef.current.keys.left = true)}
            onPointerUp={() => (stateRef.current.keys.left = false)}
            onPointerLeave={() => (stateRef.current.keys.left = false)}
            className="w-12 h-10 rounded-lg bg-[#EAF7E8] text-[#003B24] flex items-center justify-center active:bg-[#FFD43B] cursor-pointer"
            aria-label="Move Left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => (stateRef.current.keys.down = true)}
            onPointerUp={() => (stateRef.current.keys.down = false)}
            onPointerLeave={() => (stateRef.current.keys.down = false)}
            className="w-12 h-10 rounded-lg bg-[#EAF7E8] text-[#003B24] flex items-center justify-center active:bg-[#FFD43B] cursor-pointer"
            aria-label="Move Down"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => (stateRef.current.keys.right = true)}
            onPointerUp={() => (stateRef.current.keys.right = false)}
            onPointerLeave={() => (stateRef.current.keys.right = false)}
            className="w-12 h-10 rounded-lg bg-[#EAF7E8] text-[#003B24] flex items-center justify-center active:bg-[#FFD43B] cursor-pointer"
            aria-label="Move Right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
