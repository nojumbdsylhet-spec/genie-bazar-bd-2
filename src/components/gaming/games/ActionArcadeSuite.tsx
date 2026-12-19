import { Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playGameOverFx,
  playMoveFx,
  playScoreFx,
  playTone,
  playWinFx,
} from '../../../lib/gameAudio.ts';

export interface SuiteGameProps {
  muted: boolean;
  bestScore: number;
  locked?: boolean;
  onGameStart: () => void;
  onGameEnd: (score: number, durationSeconds: number, completed: boolean) => void;
}

// ============================================================
// 1. PAPER.IO: TERRITORY WARS
// ============================================================
export function PaperIoGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [percent, setPercent] = useState(0);
  const [kills, setKills] = useState(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const GRID = 44;
  const CELL = 12;
  const W = GRID * CELL;
  const H = GRID * CELL;

  const gameRef = useRef({
    owner: new Int8Array(GRID * GRID),
    trail: new Int8Array(GRID * GRID),
    bots: [] as Array<{
      id: number;
      x: number;
      y: number;
      dx: number;
      dy: number;
      color: string;
      light: string;
      alive: boolean;
      stepAcc: number;
      timer: number;
      respawn: number;
    }>,
    px: 8,
    py: 22,
    dx: 1,
    dy: 0,
    nextDx: 1,
    nextDy: 0,
    stepAcc: 0,
    startTime: 0,
    kills: 0,
    percent: 0,
    alive: true,
    swipeStart: null as { x: number; y: number } | null,
  });

  const paintTerritory = useCallback((ownerId: number, x0: number, y0: number, r: number) => {
    const g = gameRef.current;
    for (let y = Math.max(0, y0 - r); y <= Math.min(GRID - 1, y0 + r); y++) {
      for (let x = Math.max(0, x0 - r); x <= Math.min(GRID - 1, x0 + r); x++) {
        g.owner[y * GRID + x] = ownerId;
        if (g.trail[y * GRID + x] === ownerId) g.trail[y * GRID + x] = 0;
      }
    }
  }, []);

  const captureEnclosed = useCallback((ownerId: number) => {
    const g = gameRef.current;
    for (let i = 0; i < GRID * GRID; i++) {
      if (g.trail[i] === ownerId) {
        g.owner[i] = ownerId;
        g.trail[i] = 0;
      }
    }
    const outside = new Uint8Array(GRID * GRID);
    const q: number[] = [];
    const push = (x: number, y: number) => {
      if (x < 0 || x >= GRID || y < 0 || y >= GRID) return;
      const idx = y * GRID + x;
      if (outside[idx] || g.owner[idx] === ownerId) return;
      outside[idx] = 1;
      q.push(idx);
    };
    for (let x = 0; x < GRID; x++) {
      push(x, 0);
      push(x, GRID - 1);
    }
    for (let y = 0; y < GRID; y++) {
      push(0, y);
      push(GRID - 1, y);
    }
    let head = 0;
    while (head < q.length) {
      const idx = q[head++];
      const cx = idx % GRID;
      const cy = (idx / GRID) | 0;
      push(cx + 1, cy);
      push(cx - 1, cy);
      push(cx, cy + 1);
      push(cx, cy - 1);
    }
    for (let i = 0; i < GRID * GRID; i++) {
      if (!outside[i]) g.owner[i] = ownerId;
    }
  }, []);

  const resetAndStart = useCallback(() => {
    if (locked) return;
    const g = gameRef.current;
    g.owner.fill(0);
    g.trail.fill(0);
    g.px = 8;
    g.py = 22;
    g.dx = 1;
    g.dy = 0;
    g.nextDx = 1;
    g.nextDy = 0;
    g.stepAcc = 0;
    g.kills = 0;
    g.alive = true;
    g.startTime = Date.now();
    paintTerritory(1, g.px, g.py, 2);

    const botConfigs = [
      { id: 2, x: 35, y: 10, color: '#EF4444', light: '#FCA5A5' },
      { id: 3, x: 34, y: 34, color: '#3B82F6', light: '#93C5FD' },
      { id: 4, x: 10, y: 8, color: '#F59E0B', light: '#FDE68A' },
    ];
    g.bots = botConfigs.map((b) => {
      paintTerritory(b.id, b.x, b.y, 2);
      return {
        ...b,
        dx: -1,
        dy: 0,
        alive: true,
        stepAcc: 0,
        timer: 8,
        respawn: 0,
      };
    });

    setKills(0);
    setPercent(Math.round((25 / (GRID * GRID)) * 100));
    setStatus('playing');
    onGameStart();
    playMoveFx(mutedRef.current);
  }, [locked, onGameStart, paintTerritory]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      const g = gameRef.current;
      if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && g.dy !== 1) {
        e.preventDefault();
        g.nextDx = 0;
        g.nextDy = -1;
      } else if ((e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') && g.dy !== -1) {
        e.preventDefault();
        g.nextDx = 0;
        g.nextDy = 1;
      } else if ((e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') && g.dx !== 1) {
        e.preventDefault();
        g.nextDx = -1;
        g.nextDy = 0;
      } else if ((e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') && g.dx !== -1) {
        e.preventDefault();
        g.nextDx = 1;
        g.nextDy = 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette: Record<number, { base: string; trail: string }> = {
      1: { base: '#10B981', trail: '#6EE7B7' },
      2: { base: '#EF4444', trail: '#FCA5A5' },
      3: { base: '#3B82F6', trail: '#93C5FD' },
      4: { base: '#F59E0B', trail: '#FDE68A' },
    };

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = gameRef.current;

      if (status === 'playing' && g.alive) {
        g.stepAcc += dt;
        if (g.stepAcc >= 0.088) {
          g.stepAcc = 0;
          g.dx = g.nextDx;
          g.dy = g.nextDy;
          const nx = g.px + g.dx;
          const ny = g.py + g.dy;
          if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
            g.alive = false;
          } else {
            const idx = ny * GRID + nx;
            if (g.trail[idx] === 1) {
              g.alive = false;
            } else {
              // Hit rival trail -> kill rival!
              const hitTrail = g.trail[idx];
              if (hitTrail > 1) {
                const victim = g.bots.find((b) => b.id === hitTrail);
                if (victim && victim.alive) {
                  victim.alive = false;
                  victim.respawn = 4.5;
                  g.kills += 1;
                  setKills(g.kills);
                  for (let i = 0; i < GRID * GRID; i++) {
                    if (g.trail[i] === victim.id) g.trail[i] = 0;
                  }
                  playScoreFx(mutedRef.current);
                }
              }

              g.px = nx;
              g.py = ny;
              if (g.owner[idx] === 1) {
                let hadTrail = false;
                for (let i = 0; i < GRID * GRID; i++) {
                  if (g.trail[i] === 1) {
                    hadTrail = true;
                    break;
                  }
                }
                if (hadTrail) {
                  captureEnclosed(1);
                  playWinFx(mutedRef.current);
                }
              } else {
                g.trail[idx] = 1;
              }
            }
          }

          let owned = 0;
          for (let i = 0; i < GRID * GRID; i++) {
            if (g.owner[i] === 1) owned++;
          }
          const pct = Math.min(100, Math.round((owned / (GRID * GRID)) * 100));
          if (pct !== g.percent) {
            g.percent = pct;
            setPercent(pct);
          }

          if (!g.alive) {
            setStatus('over');
            playGameOverFx(mutedRef.current);
            const score = pct * 10 + g.kills * 120;
            onGameEnd(score, Math.round((Date.now() - g.startTime) / 1000), pct >= 90);
          }
        }

        // Update AI bots
        for (const bot of g.bots) {
          if (!bot.alive) {
            bot.respawn -= dt;
            if (bot.respawn <= 0) {
              bot.x = 5 + Math.floor(Math.random() * (GRID - 10));
              bot.y = 5 + Math.floor(Math.random() * (GRID - 10));
              bot.alive = true;
              paintTerritory(bot.id, bot.x, bot.y, 1);
            }
            continue;
          }
          bot.stepAcc += dt;
          if (bot.stepAcc < 0.145) continue;
          bot.stepAcc = 0;
          bot.timer -= 1;
          if (bot.timer <= 0 || bot.x <= 2 || bot.x >= GRID - 3 || bot.y <= 2 || bot.y >= GRID - 3) {
            const dirs = [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ].filter(([dx, dy]) => {
              if (dx === -bot.dx && dy === -bot.dy) return false;
              const tx = bot.x + dx;
              const ty = bot.y + dy;
              return tx >= 1 && tx < GRID - 1 && ty >= 1 && ty < GRID - 1;
            });
            const pick = dirs[Math.floor(Math.random() * dirs.length)] || [1, 0];
            bot.dx = pick[0];
            bot.dy = pick[1];
            bot.timer = 4 + Math.floor(Math.random() * 6);
          }
          const bx = bot.x + bot.dx;
          const by = bot.y + bot.dy;
          if (bx >= 0 && bx < GRID && by >= 0 && by < GRID) {
            const bidx = by * GRID + bx;
            if (g.trail[bidx] === 1) {
              // Bot cut player trail!
              g.alive = false;
              setStatus('over');
              playGameOverFx(mutedRef.current);
              onGameEnd(g.percent * 10 + g.kills * 120, Math.round((Date.now() - g.startTime) / 1000), false);
            } else if (g.trail[bidx] === bot.id) {
              bot.alive = false;
              bot.respawn = 4;
              for (let i = 0; i < GRID * GRID; i++) {
                if (g.trail[i] === bot.id) g.trail[i] = 0;
              }
            } else {
              bot.x = bx;
              bot.y = by;
              if (g.owner[bidx] === bot.id) {
                captureEnclosed(bot.id);
              } else {
                g.trail[bidx] = bot.id;
              }
            }
          }
        }
      }

      // Draw sunlit arena background
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= GRID; i++) {
        ctx.beginPath();
        ctx.moveTo(i * CELL, 0);
        ctx.lineTo(i * CELL, H);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * CELL);
        ctx.lineTo(W, i * CELL);
        ctx.stroke();
      }

      // Draw territories & trails
      for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
          const idx = y * GRID + x;
          const own = g.owner[idx];
          if (own > 0 && palette[own]) {
            ctx.fillStyle = palette[own].base;
            ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
            // subtle 3D bottom lip for realism
            if (y === GRID - 1 || g.owner[(y + 1) * GRID + x] !== own) {
              ctx.fillStyle = 'rgba(0,0,0,0.18)';
              ctx.fillRect(x * CELL, y * CELL + CELL - 3, CELL, 3);
            }
          }
          const tr = g.trail[idx];
          if (tr > 0 && palette[tr]) {
            ctx.fillStyle = palette[tr].trail;
            ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
          }
        }
      }

      // Draw bots with elevated shadow
      for (const bot of g.bots) {
        if (!bot.alive) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(bot.x * CELL + 1, bot.y * CELL + 3, CELL - 1, CELL - 1);
        ctx.fillStyle = bot.color;
        ctx.fillRect(bot.x * CELL - 1, bot.y * CELL - 1, CELL + 2, CELL + 2);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.strokeRect(bot.x * CELL - 1, bot.y * CELL - 1, CELL + 2, CELL + 2);
      }

      // Draw player cube
      if (g.alive || status === 'idle') {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(g.px * CELL, g.py * CELL + 3, CELL + 2, CELL + 2);
        ctx.fillStyle = '#059669';
        ctx.fillRect(g.px * CELL - 1, g.py * CELL - 1, CELL + 3, CELL + 3);
        ctx.fillStyle = '#FFD43B';
        ctx.fillRect(g.px * CELL + 2, g.py * CELL + 2, CELL - 3, CELL - 3);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [status, captureEnclosed, onGameEnd, paintTerritory]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    gameRef.current.swipeStart = { x: e.clientX, y: e.clientY };
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = gameRef.current.swipeStart;
    if (!start || status !== 'playing') return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) < 18) return;
    const g = gameRef.current;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0 && g.dx !== -1) { g.nextDx = 1; g.nextDy = 0; }
      else if (dx < 0 && g.dx !== 1) { g.nextDx = -1; g.nextDy = 0; }
    } else {
      if (dy > 0 && g.dy !== -1) { g.nextDx = 0; g.nextDy = 1; }
      else if (dy < 0 && g.dy !== 1) { g.nextDx = 0; g.nextDy = -1; }
    }
    gameRef.current.swipeStart = null;
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm font-mono-num font-bold text-slate-900 bg-white/95 border border-slate-200 shadow-sm px-4 py-2 rounded-xl w-full max-w-[540px]">
        <span className="text-sky-600">Territory: {percent}%</span>
        <span className="text-slate-300">·</span>
        <span className="text-rose-500">KOs: {kills}</span>
        <span className="text-slate-300">·</span>
        <span className="text-indigo-600">Best: {bestScore}</span>
      </div>

      <div className="relative w-full max-w-[540px] aspect-square rounded-2xl overflow-hidden border-2 border-slate-300 shadow-xl bg-[#F8FAFC]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          className="w-full h-full block touch-none"
        />

        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-slate-900/68 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white gap-3 gb-game-fade-in">
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight drop-shadow">
              {status === 'over' ? `Eliminated! ${percent}% Claimed` : 'Paper.io: Territory Wars'}
            </h3>
            <p className="text-xs sm:text-sm text-white/90 max-w-xs">
              {status === 'over'
                ? `Score: ${percent * 10 + kills * 120} · KOs: ${kills}`
                : 'Loop outside your zone to conquer territory. Cut rival trails to knock them out!'}
            </p>
            <button
              type="button"
              onClick={resetAndStart}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 text-white font-bold text-sm shadow-lg hover:scale-105 transition-transform cursor-pointer"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{status === 'over' ? 'Play Again' : 'PLAY'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 2. TEMPLE ENDLESS RUNNER (Pseudo-3D Vanishing Perspective)
// ============================================================
export function TempleRunnerGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [coins, setCoins] = useState(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const stateRef = useRef({
    lane: 1,
    visualLane: 1,
    jumpY: 0,
    vy: 0,
    slideTimer: 0,
    speed: 0.72,
    distance: 0,
    coins: 0,
    spawnTimer: 0.7,
    startTime: 0,
    obstacles: [] as Array<{ lane: number; z: number; kind: 'pillar' | 'bar' | 'coin' }>,
    swipe: null as { x: number; y: number } | null,
  });

  const start = useCallback(() => {
    if (locked) return;
    const s = stateRef.current;
    s.lane = 1;
    s.visualLane = 1;
    s.jumpY = 0;
    s.vy = 0;
    s.slideTimer = 0;
    s.speed = 0.72;
    s.distance = 0;
    s.coins = 0;
    s.spawnTimer = 0.6;
    s.obstacles = [];
    s.startTime = Date.now();
    setScore(0);
    setCoins(0);
    setStatus('playing');
    onGameStart();
    playMoveFx(mutedRef.current);
  }, [locked, onGameStart]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      const s = stateRef.current;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        s.lane = Math.max(0, s.lane - 1);
        playMoveFx(mutedRef.current);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        s.lane = Math.min(2, s.lane + 1);
        playMoveFx(mutedRef.current);
      } else if (e.key === 'ArrowUp' || e.key === ' ' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        if (s.jumpY <= 1) {
          s.vy = 540;
          playTone(460, 0.08, 'triangle', 0.06, mutedRef.current);
        }
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        s.slideTimer = 0.55;
        s.vy = Math.min(s.vy, -360);
        playTone(220, 0.08, 'sine', 0.06, mutedRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = 560;
    const H = 390;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;

      if (status === 'playing') {
        s.distance += s.speed * dt * 120;
        s.speed = Math.min(1.55, 0.72 + s.distance / 2800);
        s.visualLane += (s.lane - s.visualLane) * Math.min(1, dt * 13);
        if (s.jumpY > 0 || s.vy > 0) {
          s.jumpY += s.vy * dt;
          s.vy -= 1450 * dt;
          if (s.jumpY < 0) {
            s.jumpY = 0;
            s.vy = 0;
          }
        }
        if (s.slideTimer > 0) s.slideTimer -= dt;

        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          s.spawnTimer = Math.max(0.45, 0.95 - s.distance / 4500);
          const obsLane = Math.floor(Math.random() * 3);
          const roll = Math.random();
          const kind = roll < 0.45 ? 'pillar' : roll < 0.75 ? 'bar' : 'coin';
          s.obstacles.push({ lane: obsLane, z: 1.0, kind });
          if (kind !== 'coin') {
            const cLane = (obsLane + 1 + Math.floor(Math.random() * 2)) % 3;
            s.obstacles.push({ lane: cLane, z: 1.0, kind: 'coin' });
          }
        }

        let hit = false;
        s.obstacles = s.obstacles.filter((o) => {
          o.z -= s.speed * dt * 0.85;
          if (o.z <= 0.14 && o.z >= 0.04 && Math.abs(o.lane - s.visualLane) < 0.44) {
            if (o.kind === 'coin') {
              s.coins += 1;
              setCoins(s.coins);
              playScoreFx(mutedRef.current);
              return false;
            }
            if (o.kind === 'bar' && s.slideTimer > 0) return o.z > -0.1;
            if (o.kind === 'pillar' && s.jumpY > 56) return o.z > -0.1;
            hit = true;
          }
          return o.z > -0.1;
        });

        const curScore = Math.floor(s.distance) + s.coins * 15;
        setScore(curScore);
        if (hit) {
          setStatus('over');
          playGameOverFx(mutedRef.current);
          onGameEnd(curScore, Math.round((Date.now() - s.startTime) / 1000), false);
        }
      }

      // Draw atmospheric sunlit jungle sky
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.46);
      sky.addColorStop(0, '#0F4C3A');
      sky.addColorStop(0.55, '#1D784F');
      sky.addColorStop(1, '#FDE68A');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H * 0.46);

      // Sun glow
      const sun = ctx.createRadialGradient(W / 2, H * 0.32, 10, W / 2, H * 0.32, 120);
      sun.addColorStop(0, 'rgba(255, 240, 170, 0.9)');
      sun.addColorStop(1, 'rgba(255, 240, 170, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, W, H * 0.46);

      // Jungle ground
      const ground = ctx.createLinearGradient(0, H * 0.42, 0, H);
      ground.addColorStop(0, '#14532D');
      ground.addColorStop(1, '#052E16');
      ctx.fillStyle = ground;
      ctx.fillRect(0, H * 0.42, W, H * 0.58);

      // Stone temple road trapezoid
      const vpX = W / 2;
      const vpY = H * 0.42;
      const roadTopW = 48;
      const roadBotW = 390;

      ctx.fillStyle = '#78716C';
      ctx.beginPath();
      ctx.moveTo(vpX - roadTopW / 2, vpY);
      ctx.lineTo(vpX + roadTopW / 2, vpY);
      ctx.lineTo(vpX + roadBotW / 2, H);
      ctx.lineTo(vpX - roadBotW / 2, H);
      ctx.closePath();
      ctx.fill();

      // Perspective stone slabs
      ctx.strokeStyle = 'rgba(28, 25, 23, 0.35)';
      ctx.lineWidth = 2;
      const slabOffset = (s.distance * 0.08) % 1;
      for (let i = 0; i < 10; i++) {
        const t = Math.pow((i + slabOffset) / 10, 2.2);
        const y = vpY + t * (H - vpY);
        const hw = (roadTopW + t * (roadBotW - roadTopW)) / 2;
        ctx.beginPath();
        ctx.moveTo(vpX - hw, y);
        ctx.lineTo(vpX + hw, y);
        ctx.stroke();
      }
      // Lane dividers
      ctx.strokeStyle = 'rgba(255, 212, 59, 0.55)';
      ctx.lineWidth = 2;
      for (const frac of [-1 / 6, 1 / 6]) {
        ctx.beginPath();
        ctx.moveTo(vpX + roadTopW * frac, vpY);
        ctx.lineTo(vpX + roadBotW * frac, H);
        ctx.stroke();
      }

      // Draw sorted obstacles
      const sorted = [...s.obstacles].sort((a, b) => b.z - a.z);
      for (const o of sorted) {
        if (o.z <= 0) continue;
        const t = Math.pow(1 - o.z, 2.1);
        const y = vpY + t * (H - vpY);
        const roadW = roadTopW + t * (roadBotW - roadTopW);
        const laneOffset = (o.lane - 1) * (roadW / 3);
        const x = vpX + laneOffset;
        const scale = 0.25 + t * 0.95;

        if (o.kind === 'coin') {
          ctx.fillStyle = '#FFD43B';
          ctx.beginPath();
          ctx.ellipse(x, y - 24 * scale, 12 * scale, 15 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#92400E';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (o.kind === 'pillar') {
          const pw = 68 * scale;
          const ph = 44 * scale;
          ctx.fillStyle = '#44403C';
          ctx.fillRect(x - pw / 2, y - ph, pw, ph);
          ctx.fillStyle = '#F97316';
          ctx.fillRect(x - pw / 2 + 4, y - ph + 4, pw - 8, 8 * scale);
        } else {
          // Overhead stone arch (slide under!)
          const pw = 80 * scale;
          const barY = y - 78 * scale;
          ctx.fillStyle = '#57534E';
          ctx.fillRect(x - pw / 2, barY, pw, 36 * scale);
          ctx.fillStyle = '#DC2626';
          ctx.fillRect(x - pw / 2, barY + 26 * scale, pw, 8 * scale);
        }
      }

      // Draw explorer runner with shadow
      const playerX = vpX + (s.visualLane - 1) * (roadBotW / 3.15);
      const baseY = H - 36;
      const bodyH = s.slideTimer > 0 ? 28 : 58;
      const runBob = status === 'playing' && s.jumpY <= 1 ? Math.sin(now * 0.02) * 4 : 0;

      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(playerX, baseY + 6, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(playerX - 15, baseY - s.jumpY - bodyH + runBob, 30, bodyH - 12);
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(playerX, baseY - s.jumpY - bodyH - 8 + runBob, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(playerX - 13, baseY - s.jumpY - bodyH - 20 + runBob, 26, 7);

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [status, onGameEnd]);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm font-mono-num font-bold text-amber-100 bg-[#2e1e0f] border border-amber-500/35 px-4 py-2 rounded-xl w-full max-w-[560px]">
        <span>Score: <strong className="text-amber-300">{score}</strong></span>
        <span className="text-amber-500/50">·</span>
        <span>Idols: <strong className="text-yellow-300">{coins}</strong></span>
        <span className="text-amber-500/50">·</span>
        <span>Best: {bestScore}</span>
      </div>
      <div className="relative w-full max-w-[560px] aspect-[560/390] rounded-2xl overflow-hidden border-2 border-amber-700/60 shadow-2xl bg-[#1c1308]">
        <canvas
          ref={canvasRef}
          width={560}
          height={390}
          className="w-full h-full block touch-none"
          onPointerDown={(e) => {
            stateRef.current.swipe = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            const st = stateRef.current.swipe;
            if (!st || status !== 'playing') return;
            const dx = e.clientX - st.x;
            const dy = e.clientY - st.y;
            const s = stateRef.current;
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 20) {
              s.lane = dx > 0 ? Math.min(2, s.lane + 1) : Math.max(0, s.lane - 1);
            } else if (dy < -20 && s.jumpY <= 1) {
              s.vy = 540;
            } else if (dy > 20) {
              s.slideTimer = 0.55;
            }
            s.swipe = null;
          }}
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#1a1106]/76 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white gap-3 gb-game-fade-in">
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-amber-300 drop-shadow">
              {status === 'over' ? `Run Ended · ${score} pts` : 'Temple Endless Runner'}
            </h3>
            <p className="text-xs sm:text-sm text-amber-50/90 max-w-xs">
              Jump over low stone traps, slide under overhead arches, and grab golden idols!
            </p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-b from-amber-300 to-orange-600 text-[#2b1202] font-extrabold text-sm shadow-lg hover:scale-105 transition-transform cursor-pointer"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{status === 'over' ? 'Run Again' : 'START RUN'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 3. SHARK OCEAN HUNT (Hungry Shark Inspired)
// ============================================================
export function SharkEvolutionGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [hunger, setHunger] = useState(100);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const W = 580;
  const H = 370;
  const sRef = useRef({
    x: 160,
    y: 185,
    angle: 0,
    targetX: 260,
    targetY: 185,
    boost: false,
    size: 1,
    hunger: 100,
    score: 0,
    startTime: 0,
    keys: {} as Record<string, boolean>,
    fish: [] as Array<{ x: number; y: number; vx: number; r: number; color: string; pts: number; isMine?: boolean }>,
    bubbles: [] as Array<{ x: number; y: number; r: number; vy: number }>,
  });

  const spawnFish = useCallback(() => {
    const isMine = Math.random() < 0.16;
    const fromRight = Math.random() < 0.6;
    return {
      x: fromRight ? W + 25 : -25,
      y: 52 + Math.random() * (H - 84),
      vx: (fromRight ? -1 : 1) * (1.2 + Math.random() * 1.8),
      r: isMine ? 14 : 8 + Math.random() * 7,
      color: isMine ? '#1F2937' : ['#F97316', '#38BDF8', '#FACC15', '#F43F5E'][Math.floor(Math.random() * 4)],
      pts: isMine ? 0 : 15,
      isMine,
    };
  }, []);

  const start = useCallback(() => {
    if (locked) return;
    const s = sRef.current;
    s.x = 180;
    s.y = 185;
    s.size = 1;
    s.hunger = 100;
    s.score = 0;
    s.startTime = Date.now();
    s.fish = Array.from({ length: 14 }, () => ({
      ...spawnFish(),
      x: Math.random() * W,
    }));
    s.bubbles = Array.from({ length: 18 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 2 + Math.random() * 4,
      vy: 0.5 + Math.random() * 1.2,
    }));
    setScore(0);
    setHunger(100);
    setStatus('playing');
    onGameStart();
  }, [locked, onGameStart, spawnFish]);

  useEffect(() => {
    const dn = (e: KeyboardEvent) => {
      sRef.current.keys[e.code] = true;
      if (e.code === 'Space') sRef.current.boost = true;
    };
    const up = (e: KeyboardEvent) => {
      sRef.current.keys[e.code] = false;
      if (e.code === 'Space') sRef.current.boost = false;
    };
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sRef.current;

      if (status === 'playing') {
        let kx = 0;
        let ky = 0;
        if (s.keys.ArrowLeft || s.keys.KeyA) kx -= 1;
        if (s.keys.ArrowRight || s.keys.KeyD) kx += 1;
        if (s.keys.ArrowUp || s.keys.KeyW) ky -= 1;
        if (s.keys.ArrowDown || s.keys.KeyS) ky += 1;
        const speed = s.boost ? 280 : 185;
        if (kx || ky) {
          const mag = Math.hypot(kx, ky);
          s.x += (kx / mag) * speed * dt;
          s.y += (ky / mag) * speed * dt;
          s.angle = Math.atan2(ky, kx);
          s.targetX = s.x;
          s.targetY = s.y;
        } else {
          const dx = s.targetX - s.x;
          const dy = s.targetY - s.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6) {
            s.x += (dx / dist) * Math.min(dist, speed * dt);
            s.y += (dy / dist) * Math.min(dist, speed * dt);
            s.angle = Math.atan2(dy, dx);
          }
        }
        s.x = Math.max(24, Math.min(W - 24, s.x));
        s.y = Math.max(38, Math.min(H - 24, s.y));
        s.hunger = Math.max(0, s.hunger - (s.boost ? 6.5 : 3.2) * dt);

        s.fish.forEach((f, idx) => {
          f.x += f.vx * (dt * 60);
          const dist = Math.hypot(f.x - s.x, f.y - s.y);
          if (dist < 24 * s.size + f.r) {
            if (f.isMine) {
              s.hunger = Math.max(0, s.hunger - 26);
              playGameOverFx(mutedRef.current);
              s.fish[idx] = spawnFish();
            } else {
              s.score += f.pts;
              s.hunger = Math.min(100, s.hunger + 14);
              s.size = Math.min(1.55, 1 + s.score / 1200);
              playScoreFx(mutedRef.current);
              s.fish[idx] = spawnFish();
            }
          } else if (f.x < -50 || f.x > W + 50) {
            s.fish[idx] = spawnFish();
          }
        });

        setScore(s.score);
        setHunger(Math.round(s.hunger));
        if (s.hunger <= 0) {
          setStatus('over');
          playGameOverFx(mutedRef.current);
          onGameEnd(s.score, Math.round((Date.now() - s.startTime) / 1000), false);
        }
      }

      // Draw sunlit reef water
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0EA5E9');
      bg.addColorStop(0.45, '#0369A1');
      bg.addColorStop(1, '#082F49');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Sun rays
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(80 + i * 140, 0);
        ctx.lineTo(130 + i * 140, 0);
        ctx.lineTo(220 + i * 140, H);
        ctx.lineTo(110 + i * 140, H);
        ctx.closePath();
        ctx.fill();
      }

      // Sandy reef floor
      ctx.fillStyle = '#D6B98C';
      ctx.fillRect(0, H - 22, W, 22);

      // Bubbles
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      for (const b of s.bubbles) {
        b.y -= b.vy;
        if (b.y < 10) b.y = H - 24;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Fish & sea mines
      for (const f of s.fish) {
        if (f.isMine) {
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(f.x, f.y, 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = f.color;
          ctx.beginPath();
          ctx.ellipse(f.x, f.y, f.r * 1.25, f.r * 0.78, 0, 0, Math.PI * 2);
          ctx.fill();
          const tailDir = f.vx >= 0 ? -1 : 1;
          ctx.beginPath();
          ctx.moveTo(f.x + tailDir * f.r, f.y);
          ctx.lineTo(f.x + tailDir * (f.r + 9), f.y - 6);
          ctx.lineTo(f.x + tailDir * (f.r + 9), f.y + 6);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(f.x - tailDir * 4, f.y - 2, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Shark body
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.scale(s.size, s.size);
      // Tail wag
      const wag = Math.sin(now * 0.015) * 6;
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-42, -13 + wag);
      ctx.lineTo(-42, 13 + wag);
      ctx.closePath();
      ctx.fill();
      // Body
      const bodyGrad = ctx.createLinearGradient(0, -14, 0, 14);
      bodyGrad.addColorStop(0, '#334155');
      bodyGrad.addColorStop(0.55, '#64748B');
      bodyGrad.addColorStop(1, '#F1F5F9');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eye
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(14, -4, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(15, -5, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [status, onGameEnd, spawnFish]);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm font-mono-num font-bold text-cyan-50 bg-[#062d4d] border border-cyan-400/35 px-4 py-2 rounded-xl w-full max-w-[580px]">
        <span>Score: <strong className="text-cyan-300">{score}</strong></span>
        <span className="text-cyan-400/40">·</span>
        <span>Energy: <strong className="text-emerald-300">{hunger}%</strong></span>
        <span className="text-cyan-400/40">·</span>
        <span>Best: {bestScore}</span>
      </div>
      <div className="relative w-full max-w-[580px] aspect-[580/370] rounded-2xl overflow-hidden border-2 border-cyan-500/45 shadow-2xl bg-[#04233b]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="w-full h-full block touch-none"
          onPointerMove={(e) => {
            if (status !== 'playing') return;
            const rect = e.currentTarget.getBoundingClientRect();
            sRef.current.targetX = ((e.clientX - rect.left) / rect.width) * W;
            sRef.current.targetY = ((e.clientY - rect.top) / rect.height) * H;
          }}
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#04233b]/76 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white gap-3 gb-game-fade-in">
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-cyan-300 drop-shadow">
              {status === 'over' ? `Out of Energy · ${score} pts` : 'Shark Ocean Hunt'}
            </h3>
            <p className="text-xs sm:text-sm text-cyan-50/90 max-w-xs">
              Chomp colorful fish to grow larger and keep your Energy full. Dodge dark sea mines!
            </p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-b from-cyan-300 to-sky-500 text-slate-950 font-extrabold text-sm shadow-lg hover:scale-105 transition-transform cursor-pointer"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{status === 'over' ? 'Swim Again' : 'START HUNT'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 4. CAR RACING TURBO
// ============================================================
export function CarRacingTurboGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const W = 400;
  const H = 500;
  const sRef = useRef({
    px: 200,
    speed: 4.5,
    scroll: 0,
    score: 0,
    startTime: 0,
    spawn: 0.7,
    keys: {} as Record<string, boolean>,
    cars: [] as Array<{ x: number; y: number; color: string; speed: number; isCoin?: boolean }>,
  });

  const start = useCallback(() => {
    if (locked) return;
    const s = sRef.current;
    s.px = 200;
    s.speed = 4.6;
    s.scroll = 0;
    s.score = 0;
    s.spawn = 0.7;
    s.cars = [];
    s.startTime = Date.now();
    setScore(0);
    setStatus('playing');
    onGameStart();
  }, [locked, onGameStart]);

  useEffect(() => {
    const dn = (e: KeyboardEvent) => {
      sRef.current.keys[e.code] = true;
    };
    const up = (e: KeyboardEvent) => {
      sRef.current.keys[e.code] = false;
    };
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const lanes = [100, 166, 233, 300];
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sRef.current;

      if (status === 'playing') {
        const nitro = s.keys.Space || s.keys.ArrowUp || s.keys.KeyW;
        const spd = nitro ? s.speed * 1.45 : s.speed;
        s.scroll += spd * dt * 65;
        s.score += spd * dt * 10;
        s.speed = Math.min(9.5, 4.6 + s.score / 1200);
        if (s.keys.ArrowLeft || s.keys.KeyA) s.px -= 260 * dt;
        if (s.keys.ArrowRight || s.keys.KeyD) s.px += 260 * dt;
        s.px = Math.max(76, Math.min(324, s.px));

        s.spawn -= dt;
        if (s.spawn <= 0) {
          s.spawn = Math.max(0.45, 0.9 - s.score / 2200);
          const lx = lanes[Math.floor(Math.random() * lanes.length)];
          const isCoin = Math.random() < 0.25;
          s.cars.push({
            x: lx,
            y: -50,
            color: ['#3B82F6', '#F97316', '#A855F7', '#F43F5E'][Math.floor(Math.random() * 4)],
            speed: isCoin ? spd : spd * (0.45 + Math.random() * 0.2),
            isCoin,
          });
        }

        let crashed = false;
        s.cars = s.cars.filter((c) => {
          c.y += (c.isCoin ? spd : c.speed) * dt * 62;
          if (Math.abs(c.x - s.px) < (c.isCoin ? 26 : 30) && Math.abs(c.y - 410) < (c.isCoin ? 34 : 52)) {
            if (c.isCoin) {
              s.score += 50;
              playScoreFx(mutedRef.current);
              return false;
            }
            crashed = true;
          }
          return c.y < H + 60;
        });

        setScore(Math.floor(s.score));
        if (crashed) {
          setStatus('over');
          playGameOverFx(mutedRef.current);
          onGameEnd(Math.floor(s.score), Math.round((Date.now() - s.startTime) / 1000), false);
        }
      }

      // Grass shoulders & asphalt highway
      ctx.fillStyle = '#15803D';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#334155';
      ctx.fillRect(54, 0, 292, H);
      ctx.fillStyle = '#FFD43B';
      ctx.fillRect(54, 0, 6, H);
      ctx.fillRect(340, 0, 6, H);

      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 3;
      ctx.setLineDash([28, 28]);
      ctx.lineDashOffset = -s.scroll;
      for (const lx of [133, 200, 266]) {
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, H);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      for (const c of s.cars) {
        if (c.isCoin) {
          ctx.fillStyle = '#FFD43B';
          ctx.beginPath();
          ctx.arc(c.x, c.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#92400E';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(c.x - 16, c.y - 26, 36, 56);
          ctx.fillStyle = c.color;
          ctx.beginPath();
          ctx.roundRect(c.x - 18, c.y - 28, 36, 56, 8);
          ctx.fill();
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(c.x - 13, c.y - 12, 26, 16);
          ctx.fillStyle = '#FEF08A';
          ctx.fillRect(c.x - 15, c.y + 23, 8, 4);
          ctx.fillRect(c.x + 7, c.y + 23, 8, 4);
        }
      }

      // Player sports car
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(s.px - 16, 410 - 26, 36, 58);
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.roundRect(s.px - 18, 410 - 28, 36, 58, 9);
      ctx.fill();
      ctx.fillStyle = '#FFD43B';
      ctx.fillRect(s.px - 4, 410 - 28, 8, 58);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(s.px - 13, 410 - 15, 26, 14);

      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [status, onGameEnd]);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex items-center justify-center gap-4 text-xs sm:text-sm font-mono-num font-bold text-white bg-zinc-900 border border-red-500/40 px-4 py-2 rounded-xl w-full max-w-[400px]">
        <span>Score: <strong className="text-amber-400">{score}</strong></span>
        <span className="text-white/30">·</span>
        <span>Best: <strong className="text-red-400">{bestScore}</strong></span>
      </div>
      <div className="relative w-full max-w-[400px] aspect-[4/5] rounded-2xl overflow-hidden border-2 border-zinc-700 shadow-2xl bg-[#1E293B]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="w-full h-full block touch-none"
          onPointerMove={(e) => {
            if (status !== 'playing' || (e.buttons === 0 && e.pointerType === 'mouse')) return;
            const rect = e.currentTarget.getBoundingClientRect();
            sRef.current.px = Math.max(76, Math.min(324, ((e.clientX - rect.left) / rect.width) * W));
          }}
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-zinc-950/78 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white gap-3 gb-game-fade-in">
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-red-400 drop-shadow">
              {status === 'over' ? `Crash! ${score} pts` : 'Car Racing Turbo'}
            </h3>
            <p className="text-xs text-zinc-200">Steer through highway traffic, collect coins, and hold Nitro!</p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-red-500 to-orange-500 text-white font-extrabold text-sm shadow-lg hover:scale-105 transition-transform cursor-pointer"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{status === 'over' ? 'Race Again' : 'START RACE'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 5. FLYING BIRD
// ============================================================
export function FlyingBirdGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const W = 420;
  const H = 440;
  const sRef = useRef({
    y: 200,
    vy: 0,
    score: 0,
    startTime: 0,
    pipes: [] as Array<{ x: number; gapY: number; passed: boolean }>,
    scroll: 0,
  });

  const flap = useCallback(() => {
    if (locked) return;
    if (status !== 'playing') {
      sRef.current = {
        y: 200,
        vy: -275,
        score: 0,
        startTime: Date.now(),
        pipes: [{ x: 460, gapY: 185, passed: false }],
        scroll: 0,
      };
      setScore(0);
      setStatus('playing');
      onGameStart();
      playTone(480, 0.06, 'sine', 0.06, mutedRef.current);
      return;
    }
    sRef.current.vy = -275;
    playTone(480, 0.06, 'sine', 0.06, mutedRef.current);
  }, [locked, onGameStart, status]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flap]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sRef.current;
      const gap = 128;

      if (status === 'playing') {
        s.scroll += 130 * dt;
        s.y += s.vy * dt;
        s.vy += 680 * dt;

        if (s.pipes.length === 0 || s.pipes[s.pipes.length - 1].x < W - 210) {
          s.pipes.push({ x: W + 60, gapY: 110 + Math.random() * 190, passed: false });
        }

        let dead = s.y < 14 || s.y > H - 46;
        s.pipes = s.pipes.filter((p) => {
          p.x -= 148 * dt;
          if (!p.passed && p.x + 28 < 105) {
            p.passed = true;
            s.score += 1;
            setScore(s.score);
            playScoreFx(mutedRef.current);
          }
          if (p.x < 120 && p.x + 56 > 90) {
            if (s.y - 12 < p.gapY - gap / 2 || s.y + 12 > p.gapY + gap / 2) {
              dead = true;
            }
          }
          return p.x > -70;
        });

        if (dead) {
          setStatus('over');
          playGameOverFx(mutedRef.current);
          onGameEnd(s.score, Math.round((Date.now() - s.startTime) / 1000), false);
        }
      }

      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#38BDF8');
      sky.addColorStop(0.75, '#BAE6FD');
      sky.addColorStop(1, '#E0F2FE');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Soft clouds
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 150 - s.scroll * 0.25) % (W + 120) + (W + 120)) % (W + 120) - 60;
        ctx.beginPath();
        ctx.ellipse(cx, 70 + (i % 2) * 35, 36, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pipes
      for (const p of s.pipes) {
        const topH = p.gapY - gap / 2;
        const botY = p.gapY + gap / 2;
        const pg = ctx.createLinearGradient(p.x, 0, p.x + 56, 0);
        pg.addColorStop(0, '#15803D');
        pg.addColorStop(0.5, '#22C55E');
        pg.addColorStop(1, '#14532D');
        ctx.fillStyle = pg;
        ctx.fillRect(p.x, 0, 56, topH);
        ctx.fillRect(p.x - 4, topH - 18, 64, 18);
        ctx.fillRect(p.x, botY, 56, H - botY - 36);
        ctx.fillRect(p.x - 4, botY, 64, 18);
      }

      // Ground
      ctx.fillStyle = '#059669';
      ctx.fillRect(0, H - 36, W, 10);
      ctx.fillStyle = '#92400E';
      ctx.fillRect(0, H - 26, W, 26);

      // Bird
      ctx.save();
      ctx.translate(105, s.y);
      ctx.rotate(Math.max(-0.5, Math.min(0.6, s.vy / 500)));
      ctx.fillStyle = '#FFD43B';
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(14, -2);
      ctx.lineTo(24, 3);
      ctx.lineTo(14, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(7, -4, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(8, -4, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [status, onGameEnd]);

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex items-center justify-center gap-4 text-xs sm:text-sm font-mono-num font-bold text-white bg-sky-600 border border-sky-300/60 px-4 py-2 rounded-xl w-full max-w-[420px] shadow-sm">
        <span>Score: <strong className="text-yellow-300">{score}</strong></span>
        <span className="text-sky-200/60">·</span>
        <span>Best: {bestScore}</span>
      </div>
      <div className="relative w-full max-w-[420px] aspect-[420/440] rounded-2xl overflow-hidden border-2 border-sky-300 shadow-2xl bg-[#38BDF8]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={flap}
          className="w-full h-full block touch-none cursor-pointer"
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-sky-950/52 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center text-white gap-3 pointer-events-none gb-game-fade-in">
            <h3 className="font-display text-3xl font-extrabold text-yellow-300 drop-shadow-md">
              {status === 'over' ? `Score: ${score}` : 'Flying Bird'}
            </h3>
            <p className="text-xs font-semibold text-white/95 drop-shadow">Tap anywhere or press Flap / Space to fly!</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 6. FRUIT SLICE
// ============================================================
export function FruitSliceGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const W = 540;
  const H = 380;

  const sRef = useRef({
    fruits: [] as Array<{ x: number; y: number; vx: number; vy: number; r: number; color: string; bomb?: boolean; sliced?: boolean }>,
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; color: string; life: number }>,
    trail: [] as Array<{ x: number; y: number; life: number }>,
    spawnTimer: 0.5,
    score: 0,
    lives: 3,
    startTime: 0,
    slicing: false,
  });

  const start = useCallback(() => {
    if (locked) return;
    sRef.current = {
      fruits: [],
      particles: [],
      trail: [],
      spawnTimer: 0.35,
      score: 0,
      lives: 3,
      startTime: Date.now(),
      slicing: false,
    };
    setScore(0);
    setLives(3);
    setStatus('playing');
    onGameStart();
  }, [locked, onGameStart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const fruitColors = ['#EF4444', '#F97316', '#22C55E', '#EAB308', '#EC4899'];
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sRef.current;

      if (status === 'playing') {
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          s.spawnTimer = 0.65 + Math.random() * 0.6;
          const count = Math.random() < 0.4 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            const bomb = Math.random() < 0.16;
            s.fruits.push({
              x: 90 + Math.random() * (W - 180),
              y: H + 24,
              vx: (Math.random() - 0.5) * 140,
              vy: -(460 + Math.random() * 110),
              r: bomb ? 22 : 24,
              color: bomb ? '#1E293B' : fruitColors[Math.floor(Math.random() * fruitColors.length)],
              bomb,
            });
          }
        }

        s.fruits = s.fruits.filter((f) => {
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.vy += 470 * dt;
          if (f.y > H + 50) {
            if (!f.bomb && !f.sliced) {
              s.lives = Math.max(0, s.lives - 1);
              setLives(s.lives);
              if (s.lives === 0) {
                setStatus('over');
                playGameOverFx(mutedRef.current);
                onGameEnd(s.score, Math.round((Date.now() - s.startTime) / 1000), false);
              }
            }
            return false;
          }
          return !f.sliced;
        });
      }

      // Wooden dojo backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#451A03');
      bg.addColorStop(1, '#78350F');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      for (let x = 0; x < W; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }

      // Particles
      s.particles = s.particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 420 * dt;
        p.life -= dt * 2;
        if (p.life <= 0) return false;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        return true;
      });

      // Fruits
      for (const f of s.fruits) {
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        if (f.bomb) {
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(f.x - 4, f.y - f.r - 6, 8, 8);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.32)';
          ctx.beginPath();
          ctx.arc(f.x - 7, f.y - 7, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Blade trail
      s.trail = s.trail.filter((t) => {
        t.life -= dt * 5;
        return t.life > 0;
      });
      if (s.trail.length > 1) {
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        s.trail.forEach((t, i) => {
          if (i === 0) ctx.moveTo(t.x, t.y);
          else ctx.lineTo(t.x, t.y);
        });
        ctx.stroke();
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [status, onGameEnd]);

  const sliceAt = (clientX: number, clientY: number, rect: DOMRect) => {
    const s = sRef.current;
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    s.trail.push({ x, y, life: 1 });
    if (status !== 'playing') return;
    for (const f of s.fruits) {
      if (f.sliced) continue;
      if (Math.hypot(f.x - x, f.y - y) < f.r + 14) {
        f.sliced = true;
        if (f.bomb) {
          setStatus('over');
          playGameOverFx(mutedRef.current);
          onGameEnd(s.score, Math.round((Date.now() - s.startTime) / 1000), false);
          return;
        }
        s.score += 10;
        setScore(s.score);
        playScoreFx(mutedRef.current);
        for (let i = 0; i < 8; i++) {
          s.particles.push({
            x: f.x,
            y: f.y,
            vx: (Math.random() - 0.5) * 260,
            vy: (Math.random() - 0.5) * 260,
            color: f.color,
            life: 1,
          });
        }
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="flex items-center justify-center gap-4 text-xs sm:text-sm font-mono-num font-bold text-amber-50 bg-[#3d1d0c] border border-orange-500/40 px-4 py-2 rounded-xl w-full max-w-[540px]">
        <span>Score: <strong className="text-amber-300">{score}</strong></span>
        <span className="text-orange-300/40">·</span>
        <span>Lives: <strong className="text-rose-400">{'❤'.repeat(Math.max(0, lives))}</strong></span>
        <span className="text-orange-300/40">·</span>
        <span>Best: {bestScore}</span>
      </div>
      <div className="relative w-full max-w-[540px] aspect-[540/380] rounded-2xl overflow-hidden border-2 border-amber-700/60 shadow-2xl bg-[#451A03]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="w-full h-full block touch-none cursor-crosshair"
          onPointerDown={(e) => {
            sRef.current.slicing = true;
            sliceAt(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
          }}
          onPointerMove={(e) => {
            if (!sRef.current.slicing) return;
            sliceAt(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
          }}
          onPointerUp={() => {
            sRef.current.slicing = false;
          }}
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#2d1002]/78 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white gap-3 gb-game-fade-in">
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-amber-300 drop-shadow">
              {status === 'over' ? `Game Over · ${score} pts` : 'Fruit Slice'}
            </h3>
            <p className="text-xs text-amber-50/90">Swipe across flying fruits and avoid dark bombs!</p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 text-white font-extrabold text-sm shadow-lg hover:scale-105 transition-transform cursor-pointer"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{status === 'over' ? 'Slice Again' : 'START SLICING'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
