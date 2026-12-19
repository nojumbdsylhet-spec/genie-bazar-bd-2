import { Play, RotateCcw, Users, Bot } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playGameOverFx,
  playMoveFx,
  playScoreFx,
  playTone,
  playWinFx,
} from '../../../lib/gameAudio.ts';
import type { SuiteGameProps } from './ActionArcadeSuite.tsx';

// ============================================================
// 1. PIANO BEAT TILES
// ============================================================
const MELODY_FREQS = [
  261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66,
  329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63, 261.63,
];

export function PianoBeatTilesGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [, setTick] = useState(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const stateRef = useRef({
    tiles: [] as Array<{ id: number; lane: number; y: number; hit: boolean }>,
    nextId: 1,
    spawnDist: 0,
    speed: 240,
    score: 0,
    streak: 0,
    noteIdx: 0,
    lastTs: 0,
    startTime: 0,
    running: false,
  });

  const endGame = useCallback(() => {
    const s = stateRef.current;
    s.running = false;
    setStatus('over');
    if (!mutedRef.current) playGameOverFx(false);
    const dur = Math.max(1, Math.round((Date.now() - s.startTime) / 1000));
    onGameEnd(s.score, dur, false);
  }, [onGameEnd]);

  const start = useCallback(() => {
    if (locked) return;
    const s = stateRef.current;
    s.tiles = [
      { id: 1, lane: Math.floor(Math.random() * 4), y: -60, hit: false },
      { id: 2, lane: Math.floor(Math.random() * 4), y: -175, hit: false },
      { id: 3, lane: Math.floor(Math.random() * 4), y: -290, hit: false },
    ];
    s.nextId = 4;
    s.spawnDist = 0;
    s.speed = 230;
    s.score = 0;
    s.streak = 0;
    s.noteIdx = 0;
    s.lastTs = performance.now();
    s.startTime = Date.now();
    s.running = true;
    setScore(0);
    setStreak(0);
    setStatus('playing');
    onGameStart();
  }, [locked, onGameStart]);

  useEffect(() => {
    if (status !== 'playing') return;
    let raf = 0;
    const loop = (ts: number) => {
      const s = stateRef.current;
      if (!s.running) return;
      const dt = Math.min(0.05, (ts - s.lastTs) / 1000);
      s.lastTs = ts;
      s.speed = Math.min(540, 230 + s.score * 3.2);
      const dy = s.speed * dt;
      s.spawnDist += dy;

      for (const t of s.tiles) t.y += dy;
      if (s.tiles.some((t) => !t.hit && t.y > 410)) {
        endGame();
        return;
      }
      s.tiles = s.tiles.filter((t) => t.y < 520);
      if (s.spawnDist >= 115) {
        s.spawnDist = 0;
        s.tiles.push({
          id: s.nextId++,
          lane: Math.floor(Math.random() * 4),
          y: -115,
          hit: false,
        });
      }
      setTick((x) => (x + 1) % 10000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [endGame, status]);

  const hitLane = useCallback((lane: number) => {
    const s = stateRef.current;
    if (!s.running) return;
    const candidates = s.tiles
      .filter((t) => !t.hit && t.lane === lane && t.y > -40 && t.y < 430)
      .sort((a, b) => b.y - a.y);
    if (candidates.length === 0) {
      endGame();
      return;
    }
    const tile = candidates[0];
    tile.hit = true;
    s.score += 1;
    s.streak += 1;
    setScore(s.score);
    setStreak(s.streak);
    if (!mutedRef.current) {
      const freq = MELODY_FREQS[s.noteIdx % MELODY_FREQS.length];
      s.noteIdx++;
      playTone(freq, 0.22, 'triangle');
    }
  }, [endGame]);

  useEffect(() => {
    if (status !== 'playing') return;
    const map: Record<string, number> = { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, a: 0, s: 1, d: 2, f: 3 };
    const onKey = (e: KeyboardEvent) => {
      const lane = map[e.code] ?? map[e.key.toLowerCase()];
      if (lane === undefined) return;
      e.preventDefault();
      hitLane(lane);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hitLane, status]);

  const laneLabels = ['A', 'S', 'D', 'F'];

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full max-w-[360px] flex items-center justify-between bg-[#141438] border border-indigo-400/40 text-white rounded-xl px-4 py-2 text-xs font-bold">
        <span>Notes <strong className="font-mono-num text-cyan-300 text-base ml-1">{score}</strong></span>
        <span>Streak <strong className="font-mono-num text-fuchsia-300 text-base ml-1">×{streak}</strong></span>
        <span>Best <strong className="font-mono-num text-base ml-1">{Math.max(bestScore, score)}</strong></span>
      </div>

      <div className="relative w-full max-w-[360px] h-[420px] rounded-2xl overflow-hidden border-2 border-indigo-400/50 bg-gradient-to-b from-[#0b0e2e] via-[#171645] to-[#08071f] shadow-2xl select-none touch-none">
        <div className="grid grid-cols-4 h-full">
          {[0, 1, 2, 3].map((lane) => (
            <button
              key={lane}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                hitLane(lane);
              }}
              className="relative border-r last:border-r-0 border-white/15 h-full active:bg-white/10 cursor-pointer"
              aria-label={`Piano lane ${lane + 1}`}
            >
              <div className="absolute bottom-3 inset-x-0 text-center text-[11px] font-bold text-white/40 pointer-events-none">
                {laneLabels[lane]}
              </div>
            </button>
          ))}
        </div>

        {/* Hit line */}
        <div className="absolute bottom-[56px] inset-x-0 h-1 bg-cyan-400 shadow-[0_0_12px_#22d3ee] pointer-events-none" />

        {/* Falling glossy tiles */}
        {stateRef.current.tiles.map((t) => (
          <div
            key={t.id}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              hitLane(t.lane);
            }}
            style={{
              left: `${t.lane * 25 + 1}%`,
              width: '23%',
              top: `${t.y}px`,
              height: '98px',
            }}
            className={`absolute rounded-xl transition-opacity cursor-pointer ${
              t.hit
                ? 'bg-cyan-400/25 border border-cyan-300/60 opacity-25 pointer-events-none'
                : 'bg-gradient-to-b from-[#1e293b] via-[#090d16] to-[#020617] border-2 border-[#38bdf8]/60 shadow-[0_6px_18px_rgba(0,0,0,0.5)]'
            }`}
          />
        ))}

        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#0b0e2e]/86 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-white p-5 text-center gb-game-fade-in">
            <h3 className="font-display text-2xl font-extrabold text-cyan-300 drop-shadow">
              {status === 'over' ? 'Missed a Beat!' : 'Piano Beat Tiles'}
            </h3>
            <p className="text-xs text-indigo-100">
              {status === 'over'
                ? `Score: ${score} notes · Best: ${Math.max(bestScore, score)}`
                : 'Tap every dark glossy tile before it drops off the board! Keys A / S / D / F.'}
            </p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white font-extrabold text-sm shadow-lg cursor-pointer hover:scale-105 transition-transform"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{status === 'over' ? 'Play Again' : 'START PLAYING'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 2. BUBBLE SHOOTER
// ============================================================
const BUBBLE_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#facc15', '#a855f7'];

export function BubbleShooterGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const W = 380;
  const H = 440;
  const R = 17;
  const COLS = 10;
  const ROWS = 11;

  const stateRef = useRef({
    grid: [] as Array<Array<string | null>>,
    angle: -Math.PI / 2,
    bullet: null as { x: number; y: number; vx: number; vy: number; color: string } | null,
    curColor: BUBBLE_COLORS[0],
    nextColor: BUBBLE_COLORS[1],
    score: 0,
    startTime: 0,
    running: false,
  });

  const makeGrid = () => {
    const g: Array<Array<string | null>> = Array.from({ length: ROWS }, () =>
      Array<string | null>(COLS).fill(null)
    );
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < COLS; c++) {
        g[r][c] = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)];
      }
    }
    return g;
  };

  const bubbleCenter = (r: number, c: number) => ({
    x: c * (R * 2 + 1) + R + 15 + (r % 2 === 1 ? R * 0.5 : -R * 0.35),
    y: r * (R * 1.85) + R + 14,
  });

  const popCluster = (sr: number, sc: number, color: string) => {
    const g = stateRef.current.grid;
    const seen = new Set<string>();
    const stack: Array<[number, number]> = [[sr, sc]];
    const group: Array<[number, number]> = [];
    while (stack.length) {
      const [r, c] = stack.pop()!;
      const k = `${r},${c}`;
      if (seen.has(k) || r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
      if (g[r][c] !== color) continue;
      seen.add(k);
      group.push([r, c]);
      const dirs = [
        [0, -1], [0, 1], [-1, 0], [1, 0],
        [-1, r % 2 === 1 ? 1 : -1],
        [1, r % 2 === 1 ? 1 : -1],
      ];
      dirs.forEach(([dr, dc]) => stack.push([r + dr, c + dc]));
    }
    if (group.length >= 3) {
      group.forEach(([r, c]) => (g[r][c] = null));
      // Drop floating clusters
      const connected = new Set<string>();
      const q: Array<[number, number]> = [];
      for (let c = 0; c < COLS; c++) if (g[0][c]) q.push([0, c]);
      while (q.length) {
        const [r, c] = q.pop()!;
        const k = `${r},${c}`;
        if (connected.has(k) || r < 0 || r >= ROWS || c < 0 || c >= COLS || !g[r][c]) continue;
        connected.add(k);
        [
          [0, -1], [0, 1], [-1, 0], [1, 0],
          [-1, r % 2 === 1 ? 1 : -1],
          [1, r % 2 === 1 ? 1 : -1],
        ].forEach(([dr, dc]) => q.push([r + dr, c + dc]));
      }
      let dropped = 0;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g[r][c] && !connected.has(`${r},${c}`)) {
            g[r][c] = null;
            dropped++;
          }
        }
      }
      return group.length * 20 + dropped * 30;
    }
    return 0;
  };

  const drawBubble = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string) => {
    const grad = ctx.createRadialGradient(x - 5, y - 5, 2, x, y, R);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, color);
    grad.addColorStop(1, '#0f172a');
    ctx.beginPath();
    ctx.arc(x, y, R - 1, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#042f2e');
    bg.addColorStop(1, '#021815');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const col = s.grid[r]?.[c];
        if (!col) continue;
        const { x, y } = bubbleCenter(r, c);
        drawBubble(ctx, x, y, col);
      }
    }

    // Danger line
    ctx.strokeStyle = 'rgba(255,212,59,0.35)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(0, H - 70);
    ctx.lineTo(W, H - 70);
    ctx.stroke();
    ctx.setLineDash([]);

    // Aim line
    const sx = W / 2;
    const sy = H - 30;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(s.angle) * 140, sy + Math.sin(s.angle) * 140);
    ctx.stroke();
    ctx.setLineDash([]);

    if (s.bullet) drawBubble(ctx, s.bullet.x, s.bullet.y, s.bullet.color);
    drawBubble(ctx, sx, sy, s.curColor);
    drawBubble(ctx, sx + 55, sy + 6, s.nextColor);
  }, []);

  const start = useCallback(() => {
    if (locked) return;
    const s = stateRef.current;
    s.grid = makeGrid();
    s.bullet = null;
    s.curColor = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)];
    s.nextColor = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)];
    s.score = 0;
    s.startTime = Date.now();
    s.running = true;
    setScore(0);
    setStatus('playing');
    onGameStart();
    draw();
  }, [draw, locked, onGameStart]);

  useEffect(() => {
    stateRef.current.grid = makeGrid();
    draw();
  }, [draw]);

  useEffect(() => {
    if (status !== 'playing') return;
    let raf = 0;
    const loop = () => {
      const s = stateRef.current;
      if (!s.running) return;
      if (s.bullet) {
        s.bullet.x += s.bullet.vx;
        s.bullet.y += s.bullet.vy;
        if (s.bullet.x < R || s.bullet.x > W - R) s.bullet.vx *= -1;
        let hit = s.bullet.y <= R + 12;
        if (!hit) {
          for (let r = 0; r < ROWS && !hit; r++) {
            for (let c = 0; c < COLS; c++) {
              if (!s.grid[r][c]) continue;
              const p = bubbleCenter(r, c);
              if (Math.hypot(p.x - s.bullet.x, p.y - s.bullet.y) < R * 1.8) {
                hit = true;
                break;
              }
            }
          }
        }
        if (hit) {
          // Find nearest empty slot
          let bestR = 0;
          let bestC = 0;
          let bestD = Infinity;
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              if (s.grid[r][c]) continue;
              const p = bubbleCenter(r, c);
              const d = Math.hypot(p.x - s.bullet.x, p.y - s.bullet.y);
              if (d < bestD) {
                bestD = d;
                bestR = r;
                bestC = c;
              }
            }
          }
          s.grid[bestR][bestC] = s.bullet.color;
          const gained = popCluster(bestR, bestC, s.bullet.color);
          s.bullet = null;
          if (gained > 0) {
            s.score += gained;
            setScore(s.score);
            if (!mutedRef.current) playScoreFx(false);
          } else if (!mutedRef.current) {
            playMoveFx(false);
          }
          const anyLeft = s.grid.some((row) => row.some((v) => v !== null));
          const lost = s.grid[ROWS - 1].some((v) => v !== null);
          if (!anyLeft) {
            s.running = false;
            s.score += 500;
            setScore(s.score);
            setStatus('over');
            if (!mutedRef.current) playWinFx(false);
            onGameEnd(s.score, Math.max(1, Math.round((Date.now() - s.startTime) / 1000)), true);
            return;
          }
          if (lost) {
            s.running = false;
            setStatus('over');
            if (!mutedRef.current) playGameOverFx(false);
            onGameEnd(s.score, Math.max(1, Math.round((Date.now() - s.startTime) / 1000)), false);
            return;
          }
        }
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw, onGameEnd, status]);

  const updateAim = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    let a = Math.atan2(y - (H - 30), x - W / 2);
    if (a > -0.22) a = -0.22;
    if (a < -Math.PI + 0.22) a = -Math.PI + 0.22;
    stateRef.current.angle = a;
  };

  const shoot = () => {
    const s = stateRef.current;
    if (!s.running || s.bullet) return;
    s.bullet = {
      x: W / 2,
      y: H - 30,
      vx: Math.cos(s.angle) * 9.5,
      vy: Math.sin(s.angle) * 9.5,
      color: s.curColor,
    };
    s.curColor = s.nextColor;
    s.nextColor = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)];
    if (!mutedRef.current) playTone(520, 0.05, 'sine');
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full max-w-[380px] flex items-center justify-between bg-[#1c1e4a] border border-pink-400/35 text-white rounded-xl px-4 py-2 text-xs font-bold">
        <span>Score <strong className="font-mono-num text-pink-300 text-base ml-1">{score}</strong></span>
        <span>Best <strong className="font-mono-num text-sky-300 text-base ml-1">{Math.max(bestScore, score)}</strong></span>
      </div>
      <div className="relative rounded-2xl overflow-hidden border-2 border-indigo-400/45 shadow-2xl touch-none">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={(e) => updateAim(e.clientX, e.clientY)}
          onPointerDown={(e) => {
            updateAim(e.clientX, e.clientY);
            shoot();
          }}
          className="block max-w-full h-auto max-h-[62vh] cursor-crosshair"
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#12132e]/84 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-white p-5 text-center gb-game-fade-in">
            <h3 className="font-display text-2xl font-extrabold text-pink-300">
              {status === 'over' ? 'Round Complete' : 'Bubble Shooter'}
            </h3>
            <p className="text-xs text-indigo-100">
              {status === 'over'
                ? `Score: ${score} · Best: ${Math.max(bestScore, score)}`
                : 'Aim and bounce bubbles off the side walls to pop groups of 3+!'}
            </p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-violet-500 text-white font-extrabold text-sm shadow-lg cursor-pointer hover:scale-105 transition-transform"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{status === 'over' ? 'Play Again' : 'START SHOOTER'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 3. BRICK BREAKER
// ============================================================
export function BrickBreakerGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const W = 440;
  const H = 360;

  const stateRef = useRef({
    px: 175,
    pw: 90,
    bx: 220,
    by: 300,
    vx: 3.4,
    vy: -3.6,
    bricks: [] as Array<{ x: number; y: number; w: number; h: number; hp: number; color: string }>,
    keys: { left: false, right: false },
    score: 0,
    lives: 3,
    level: 1,
    startTime: 0,
    running: false,
  });

  const buildBricks = (lvl: number) => {
    const colors = ['#f43f5e', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6'];
    const list: Array<{ x: number; y: number; w: number; h: number; hp: number; color: string }> = [];
    const cols = 8;
    const rows = 4 + Math.min(2, lvl - 1);
    const bw = 49;
    const bh = 18;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        list.push({
          x: 12 + c * (bw + 4),
          y: 36 + r * (bh + 5),
          w: bw,
          h: bh,
          hp: r < 1 && lvl > 1 ? 2 : 1,
          color: colors[r % colors.length],
        });
      }
    }
    return list;
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;
    ctx.fillStyle = '#071b24';
    ctx.fillRect(0, 0, W, H);

    s.bricks.forEach((b) => {
      if (b.hp <= 0) return;
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillRect(b.x, b.y, b.w, 4);
      if (b.hp > 1) {
        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      }
    });

    // Metallic paddle
    const pg = ctx.createLinearGradient(s.px, H - 28, s.px, H - 14);
    pg.addColorStop(0, '#FFD43B');
    pg.addColorStop(1, '#d97706');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.roundRect(s.px, H - 28, s.pw, 13, 6);
    ctx.fill();

    // Glowing ball
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#4ADE80';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(s.bx, s.by, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }, []);

  const start = useCallback(() => {
    if (locked) return;
    const s = stateRef.current;
    s.px = 175;
    s.bx = 220;
    s.by = 300;
    s.vx = 3.5;
    s.vy = -3.8;
    s.score = 0;
    s.lives = 3;
    s.level = 1;
    s.bricks = buildBricks(1);
    s.startTime = Date.now();
    s.running = true;
    setScore(0);
    setLives(3);
    setStatus('playing');
    onGameStart();
  }, [locked, onGameStart]);

  useEffect(() => {
    stateRef.current.bricks = buildBricks(1);
    draw();
  }, [draw]);

  useEffect(() => {
    if (status !== 'playing') return;
    let raf = 0;
    const loop = () => {
      const s = stateRef.current;
      if (!s.running) return;
      if (s.keys.left) s.px = Math.max(0, s.px - 6.5);
      if (s.keys.right) s.px = Math.min(W - s.pw, s.px + 6.5);

      s.bx += s.vx;
      s.by += s.vy;
      if (s.bx < 8 || s.bx > W - 8) s.vx *= -1;
      if (s.by < 8) s.vy *= -1;

      if (s.vy > 0 && s.by >= H - 34 && s.by <= H - 16 && s.bx >= s.px && s.bx <= s.px + s.pw) {
        const hit = (s.bx - (s.px + s.pw / 2)) / (s.pw / 2);
        s.vx = hit * 5.2;
        s.vy = -Math.abs(s.vy);
        if (!mutedRef.current) playTone(380, 0.05, 'triangle');
      }

      for (const b of s.bricks) {
        if (b.hp <= 0) continue;
        if (s.bx + 7 > b.x && s.bx - 7 < b.x + b.w && s.by + 7 > b.y && s.by - 7 < b.y + b.h) {
          b.hp--;
          s.vy *= -1;
          s.score += 15;
          setScore(s.score);
          if (!mutedRef.current) playScoreFx(false);
          break;
        }
      }

      if (s.bricks.every((b) => b.hp <= 0)) {
        s.level++;
        s.bricks = buildBricks(s.level);
        s.bx = W / 2;
        s.by = 300;
        s.vy = -Math.min(5.6, 3.8 + s.level * 0.4);
        if (!mutedRef.current) playWinFx(false);
      }

      if (s.by > H + 10) {
        s.lives--;
        setLives(s.lives);
        if (s.lives <= 0) {
          s.running = false;
          setStatus('over');
          if (!mutedRef.current) playGameOverFx(false);
          onGameEnd(s.score, Math.max(1, Math.round((Date.now() - s.startTime) / 1000)), false);
          return;
        }
        s.bx = s.px + s.pw / 2;
        s.by = 290;
        s.vy = -3.8;
      }

      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw, onGameEnd, status]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.key === 'a') stateRef.current.keys.left = true;
      if (e.code === 'ArrowRight' || e.key === 'd') stateRef.current.keys.right = true;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.key === 'a') stateRef.current.keys.left = false;
      if (e.code === 'ArrowRight' || e.key === 'd') stateRef.current.keys.right = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const movePointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    stateRef.current.px = Math.max(0, Math.min(W - stateRef.current.pw, x - stateRef.current.pw / 2));
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full max-w-[440px] flex items-center justify-between bg-[#131b3d] border border-rose-500/35 text-white rounded-xl px-4 py-2 text-xs font-bold">
        <span>Score <strong className="font-mono-num text-cyan-300 text-base ml-1">{score}</strong></span>
        <span>Lives <strong className="font-mono-num text-rose-400 text-base ml-1">{'❤'.repeat(Math.max(0, lives))}</strong></span>
        <span>Best <strong className="font-mono-num text-amber-300 text-base ml-1">{Math.max(bestScore, score)}</strong></span>
      </div>
      <div className="relative rounded-2xl overflow-hidden border-2 border-cyan-400/40 shadow-2xl touch-none">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={(e) => movePointer(e.clientX)}
          onPointerDown={(e) => movePointer(e.clientX)}
          className="block max-w-full h-auto max-h-[60vh]"
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#090d21]/86 flex flex-col items-center justify-center gap-3 text-white p-5 text-center">
            <h3 className="font-display text-2xl font-extrabold text-cyan-300">
              {status === 'over' ? 'Game Over!' : 'Brick Breaker'}
            </h3>
            <p className="text-xs text-slate-200">
              Drag finger/mouse or use Left/Right arrows to bounce the ball and smash all bricks!
            </p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 text-white font-extrabold text-sm shadow-lg cursor-pointer hover:scale-105 transition-transform"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{status === 'over' ? 'Play Again' : 'START BREAKING'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 4. BASKETBALL SHOT
// ============================================================
export function BasketballShotGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(45);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const W = 420;
  const H = 360;

  const stateRef = useRef({
    bx: 90,
    by: 270,
    vx: 0,
    vy: 0,
    shooting: false,
    scoredThisShot: false,
    hoopY: 145,
    hoopDir: 1,
    dragStart: null as { x: number; y: number } | null,
    dragCur: null as { x: number; y: number } | null,
    score: 0,
    streak: 0,
    startTime: 0,
    running: false,
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    // Court backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0f2f44');
    bg.addColorStop(0.75, '#1e4b65');
    bg.addColorStop(0.76, '#c27b3b');
    bg.addColorStop(1, '#925724');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Backboard & rim
    const hx = 340;
    const hy = s.hoopY;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hx + 22, hy - 58, 10, 74);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(hx + 22, hy - 22, 10, 26);

    // Net lines
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(hx - 24 + i * 11, hy);
      ctx.lineTo(hx - 18 + i * 8, hy + 34);
      ctx.stroke();
    }

    // Orange rim
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(hx - 26, hy);
    ctx.lineTo(hx + 22, hy);
    ctx.stroke();

    // Aim trajectory preview
    if (s.dragStart && s.dragCur && !s.shooting) {
      const vx = (s.dragStart.x - s.dragCur.x) * 0.14;
      const vy = (s.dragStart.y - s.dragCur.y) * 0.14;
      ctx.fillStyle = '#FFD43B';
      for (let i = 1; i <= 12; i++) {
        const px = s.bx + vx * i * 2.2;
        const py = s.by + vy * i * 2.2 + 0.5 * 0.34 * Math.pow(i * 2.2, 2);
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Basketball
    const bgBall = ctx.createRadialGradient(s.bx - 5, s.by - 5, 2, s.bx, s.by, 18);
    bgBall.addColorStop(0, '#fdba74');
    bgBall.addColorStop(0.6, '#ea580c');
    bgBall.addColorStop(1, '#7c2d12');
    ctx.fillStyle = bgBall;
    ctx.beginPath();
    ctx.arc(s.bx, s.by, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.bx, s.by, 17, 0, Math.PI * 2);
    ctx.moveTo(s.bx - 17, s.by);
    ctx.lineTo(s.bx + 17, s.by);
    ctx.stroke();
  }, []);

  const resetBall = () => {
    const s = stateRef.current;
    s.bx = 75 + Math.random() * 55;
    s.by = 250 + Math.random() * 35;
    s.vx = 0;
    s.vy = 0;
    s.shooting = false;
    s.scoredThisShot = false;
  };

  const start = useCallback(() => {
    if (locked) return;
    const s = stateRef.current;
    s.score = 0;
    s.streak = 0;
    s.hoopY = 145;
    s.startTime = Date.now();
    s.running = true;
    resetBall();
    setScore(0);
    setStreak(0);
    setTimeLeft(45);
    setStatus('playing');
    onGameStart();
  }, [locked, onGameStart]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          const s = stateRef.current;
          s.running = false;
          setStatus('over');
          if (!mutedRef.current) playWinFx(false);
          onGameEnd(s.score, 45, true);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [onGameEnd, status]);

  useEffect(() => {
    if (status !== 'playing') return;
    let raf = 0;
    const loop = () => {
      const s = stateRef.current;
      if (!s.running) return;
      if (s.streak >= 2) {
        s.hoopY += s.hoopDir * 0.7;
        if (s.hoopY < 100 || s.hoopY > 195) s.hoopDir *= -1;
      }
      if (s.shooting) {
        const prevY = s.by;
        s.bx += s.vx;
        s.by += s.vy;
        s.vy += 0.34;

        // Backboard bounce
        if (s.bx > 352 && s.by > s.hoopY - 60 && s.by < s.hoopY + 18 && s.vx > 0) {
          s.vx = -s.vx * 0.55;
        }

        // Check basket swish
        if (!s.scoredThisShot && s.vy > 0 && prevY <= s.hoopY && s.by >= s.hoopY && s.bx > 316 && s.bx < 362) {
          s.scoredThisShot = true;
          s.streak += 1;
          const pts = 2 + Math.min(3, s.streak - 1);
          s.score += pts;
          setScore(s.score);
          setStreak(s.streak);
          if (!mutedRef.current) playScoreFx(false);
        }

        if (s.by > H + 30 || s.bx > W + 40 || s.bx < -30) {
          if (!s.scoredThisShot) {
            s.streak = 0;
            setStreak(0);
          }
          resetBall();
        }
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw, status]);

  const toCanvasPt = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full max-w-[420px] flex items-center justify-between bg-[#1d3859] border border-orange-400/40 text-white rounded-xl px-4 py-2 text-xs font-bold">
        <span>Points <strong className="font-mono-num text-orange-300 text-base ml-1">{score}</strong></span>
        <span>Streak <strong className="font-mono-num text-sky-300 text-base ml-1">×{streak}</strong></span>
        <span>Time <strong className="font-mono-num text-rose-300 text-base ml-1">{timeLeft}s</strong></span>
      </div>
      <div className="relative rounded-2xl overflow-hidden border-2 border-orange-400/45 shadow-2xl touch-none">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={(e) => {
            if (!stateRef.current.running || stateRef.current.shooting) return;
            const pt = toCanvasPt(e.clientX, e.clientY);
            stateRef.current.dragStart = pt;
            stateRef.current.dragCur = pt;
          }}
          onPointerMove={(e) => {
            if (!stateRef.current.dragStart) return;
            stateRef.current.dragCur = toCanvasPt(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            const s = stateRef.current;
            if (!s.dragStart || !s.dragCur || s.shooting) return;
            const vx = (s.dragStart.x - s.dragCur.x) * 0.14;
            const vy = (s.dragStart.y - s.dragCur.y) * 0.14;
            s.dragStart = null;
            s.dragCur = null;
            if (Math.hypot(vx, vy) < 2) return;
            s.vx = vx;
            s.vy = vy;
            s.shooting = true;
            if (!mutedRef.current) playTone(320, 0.08, 'sine');
          }}
          className="block max-w-full h-auto max-h-[60vh] cursor-grab active:cursor-grabbing"
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#10233b]/82 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-white p-5 text-center gb-game-fade-in">
            <h3 className="font-display text-2xl font-extrabold text-orange-300">
              {status === 'over' ? 'Buzzer Beater!' : 'Basketball Shot'}
            </h3>
            <p className="text-xs text-sky-100">
              {status === 'over'
                ? `Final Score: ${score} · Best: ${Math.max(bestScore, score)}`
                : 'Drag backward anywhere on the court to aim your arc & release to shoot!'}
            </p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-extrabold text-sm shadow-lg cursor-pointer hover:scale-105 transition-transform"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{status === 'over' ? 'Play Again' : 'START SHOOTING'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 5. GOLD MINER
// ============================================================
interface MinerItem {
  x: number;
  y: number;
  r: number;
  value: number;
  weight: number;
  kind: 'gold' | 'diamond' | 'rock';
  caught: boolean;
}

export function GoldMinerGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const W = 440;
  const H = 360;
  const pivotX = W / 2;
  const pivotY = 54;

  const stateRef = useRef({
    angle: 0.4,
    dir: 1,
    len: 36,
    mode: 'swing' as 'swing' | 'extend' | 'retract',
    grabbed: null as MinerItem | null,
    items: [] as MinerItem[],
    score: 0,
    running: false,
  });

  const spawnItems = (): MinerItem[] => {
    const list: MinerItem[] = [];
    for (let i = 0; i < 6; i++) {
      list.push({
        x: 45 + Math.random() * (W - 90),
        y: 120 + Math.random() * (H - 165),
        r: 14 + Math.random() * 10,
        value: Math.round(120 + Math.random() * 160),
        weight: 2.8,
        kind: 'gold',
        caught: false,
      });
    }
    for (let i = 0; i < 3; i++) {
      list.push({
        x: 45 + Math.random() * (W - 90),
        y: 160 + Math.random() * (H - 190),
        r: 10,
        value: 350,
        weight: 1.6,
        kind: 'diamond',
        caught: false,
      });
    }
    for (let i = 0; i < 4; i++) {
      list.push({
        x: 45 + Math.random() * (W - 90),
        y: 115 + Math.random() * (H - 150),
        r: 18,
        value: 35,
        weight: 4.5,
        kind: 'rock',
        caught: false,
      });
    }
    return list;
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    // Surface + underground strata
    ctx.fillStyle = '#065f46';
    ctx.fillRect(0, 0, W, 62);
    const earth = ctx.createLinearGradient(0, 62, 0, H);
    earth.addColorStop(0, '#78350f');
    earth.addColorStop(1, '#3b1d0a');
    ctx.fillStyle = earth;
    ctx.fillRect(0, 62, W, H - 62);

    // Miner winch cart
    ctx.fillStyle = '#FFD43B';
    ctx.fillRect(pivotX - 24, 34, 48, 22);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(pivotX, 54, 10, 0, Math.PI * 2);
    ctx.fill();

    // Items
    s.items.forEach((it) => {
      if (it.caught) return;
      if (it.kind === 'gold') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(it.x - it.r * 0.25, it.y - it.r * 0.25, it.r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else if (it.kind === 'diamond') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(it.x, it.y - it.r);
        ctx.lineTo(it.x + it.r, it.y);
        ctx.lineTo(it.x, it.y + it.r);
        ctx.lineTo(it.x - it.r, it.y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Steel claw line
    const tx = pivotX + Math.sin(s.angle) * s.len;
    const ty = pivotY + Math.cos(s.angle) * s.len;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.strokeStyle = '#FFD43B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI);
    ctx.stroke();

    if (s.grabbed) {
      ctx.fillStyle =
        s.grabbed.kind === 'diamond' ? '#38bdf8' : s.grabbed.kind === 'gold' ? '#facc15' : '#64748b';
      ctx.beginPath();
      ctx.arc(tx, ty + 8, s.grabbed.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);

  const launchClaw = useCallback(() => {
    const s = stateRef.current;
    if (s.running && s.mode === 'swing') {
      s.mode = 'extend';
      if (!mutedRef.current) playTone(260, 0.08, 'triangle');
    }
  }, []);

  const start = useCallback(() => {
    if (locked) return;
    const s = stateRef.current;
    s.items = spawnItems();
    s.score = 0;
    s.angle = 0;
    s.dir = 1;
    s.len = 36;
    s.mode = 'swing';
    s.grabbed = null;
    s.running = true;
    setScore(0);
    setTimeLeft(60);
    setStatus('playing');
    onGameStart();
  }, [locked, onGameStart]);

  useEffect(() => {
    stateRef.current.items = spawnItems();
    draw();
  }, [draw]);

  useEffect(() => {
    if (status !== 'playing') return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          stateRef.current.running = false;
          setStatus('over');
          if (!mutedRef.current) playWinFx(false);
          onGameEnd(stateRef.current.score, 60, true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [onGameEnd, status]);

  useEffect(() => {
    if (status !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowDown') {
        e.preventDefault();
        launchClaw();
      }
    };
    window.addEventListener('keydown', onKey);
    let raf = 0;
    const loop = () => {
      const s = stateRef.current;
      if (!s.running) return;
      if (s.mode === 'swing') {
        s.angle += 0.025 * s.dir;
        if (Math.abs(s.angle) > 1.25) s.dir *= -1;
      } else if (s.mode === 'extend') {
        s.len += 6.2;
        const tx = pivotX + Math.sin(s.angle) * s.len;
        const ty = pivotY + Math.cos(s.angle) * s.len;
        for (const it of s.items) {
          if (!it.caught && Math.hypot(it.x - tx, it.y - ty) < it.r + 8) {
            it.caught = true;
            s.grabbed = it;
            s.mode = 'retract';
            if (!mutedRef.current) playTone(440, 0.08, 'sine');
            break;
          }
        }
        if (tx < 8 || tx > W - 8 || ty > H - 8) s.mode = 'retract';
      } else if (s.mode === 'retract') {
        s.len -= s.grabbed ? 7.2 / s.grabbed.weight : 9.2;
        if (s.len <= 36) {
          s.len = 36;
          if (s.grabbed) {
            s.score += s.grabbed.value;
            setScore(s.score);
            if (!mutedRef.current) playScoreFx(false);
            s.grabbed = null;
          }
          if (s.items.every((it) => it.caught)) s.items = spawnItems();
          s.mode = 'swing';
        }
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
    };
  }, [draw, launchClaw, status]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full max-w-[440px] flex items-center justify-between bg-[#402910] border border-amber-500/40 text-white rounded-xl px-4 py-2 text-xs font-bold">
        <span>Gold <strong className="font-mono-num text-yellow-300 text-base ml-1">${score}</strong></span>
        <span>Time <strong className="font-mono-num text-rose-300 text-base ml-1">{timeLeft}s</strong></span>
        <span>Best <strong className="font-mono-num text-amber-200 text-base ml-1">${Math.max(bestScore, score)}</strong></span>
      </div>
      <div className="relative rounded-2xl overflow-hidden border-2 border-amber-600/55 shadow-2xl touch-none">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={launchClaw}
          className="block max-w-full h-auto max-h-[60vh] cursor-pointer"
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#2b1707]/84 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-white p-5 text-center gb-game-fade-in">
            <h3 className="font-display text-2xl font-extrabold text-yellow-300">
              {status === 'over' ? 'Time Up!' : 'Gold Miner'}
            </h3>
            <p className="text-xs text-amber-100">
              Tap anywhere or press Space/Down Arrow to drop the claw and mine gold & diamonds!
            </p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-b from-yellow-300 to-amber-600 text-[#2b1202] font-extrabold text-sm shadow-lg cursor-pointer hover:scale-105 transition-transform"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{status === 'over' ? 'Dig Again' : 'START MINING'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 6. TIC TAC TOE (Smart Minimax AI or 2-Player Local)
// ============================================================
const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function findTttWinner(b: Array<string | null>) {
  for (const line of TTT_LINES) {
    const [a, c, d] = line;
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return { winner: b[a]!, line };
  }
  return null;
}

function minimax(b: Array<string | null>, isMax: boolean): number {
  const res = findTttWinner(b);
  if (res?.winner === 'O') return 10;
  if (res?.winner === 'X') return -10;
  if (b.every(Boolean)) return 0;
  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (b[i]) continue;
    b[i] = isMax ? 'O' : 'X';
    const sc = minimax(b, !isMax);
    b[i] = null;
    best = isMax ? Math.max(best, sc) : Math.min(best, sc);
  }
  return best;
}

export function TicTacToeGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [board, setBoard] = useState<Array<string | null>>(Array(9).fill(null));
  const [mode, setMode] = useState<'ai' | 'pvp'>('ai');
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [wins, setWins] = useState(0);
  const [started, setStarted] = useState(false);

  const result = findTttWinner(board);
  const isDraw = !result && board.every(Boolean);

  const reset = () => {
    setBoard(Array(9).fill(null));
    setTurn('X');
  };

  const playAt = (idx: number) => {
    if (locked || board[idx] || result || isDraw) return;
    if (!started) {
      setStarted(true);
      onGameStart();
    }
    const next = [...board];
    next[idx] = turn;
    setBoard(next);
    if (!muted) playMoveFx(false);

    const w = findTttWinner(next);
    if (w) {
      if (w.winner === 'X') {
        const nextWins = wins + 1;
        setWins(nextWins);
        if (!muted) playWinFx(false);
        onGameEnd(nextWins * 100, 12, true);
      } else if (!muted) {
        playGameOverFx(false);
      }
      return;
    }
    if (next.every(Boolean)) return;

    if (mode === 'pvp') {
      setTurn(turn === 'X' ? 'O' : 'X');
    } else {
      window.setTimeout(() => {
        const copy = [...next];
        let bestMove = -1;
        let bestVal = -Infinity;
        for (let i = 0; i < 9; i++) {
          if (copy[i]) continue;
          copy[i] = 'O';
          const v = minimax(copy, false);
          copy[i] = null;
          if (v > bestVal) {
            bestVal = v;
            bestMove = i;
          }
        }
        if (bestMove >= 0) {
          copy[bestMove] = 'O';
          setBoard(copy);
          const aiW = findTttWinner(copy);
          if (aiW && !muted) playGameOverFx(false);
        }
      }, 260);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[340px] flex items-center justify-between gap-2 bg-slate-800 border border-slate-600 rounded-xl px-3 py-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => { setMode('ai'); reset(); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
              mode === 'ai' ? 'bg-sky-500 text-white' : 'bg-slate-700 text-slate-200'
            }`}
          >
            <Bot className="w-3.5 h-3.5" /> AI
          </button>
          <button
            type="button"
            onClick={() => { setMode('pvp'); reset(); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
              mode === 'pvp' ? 'bg-sky-500 text-white' : 'bg-slate-700 text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> 2P
          </button>
        </div>
        <span className="text-xs font-bold text-slate-100 font-mono-num">
          Wins: {wins} · Best: {Math.max(bestScore, wins * 100)}
        </span>
      </div>

      <div className="w-full max-w-[340px] aspect-square rounded-2xl bg-[#3e2a1f] border-4 border-[#5e4131] p-3 grid grid-cols-3 gap-2.5 shadow-2xl">
        {board.map((val, i) => {
          const hit = result?.line.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => playAt(i)}
              className={`rounded-xl font-display text-5xl font-black flex items-center justify-center transition-all cursor-pointer shadow-inner ${
                hit
                  ? 'bg-amber-300 text-slate-900 scale-[1.03]'
                  : 'bg-[#1f2937] hover:bg-[#2b374a] border border-white/10'
              }`}
            >
              <span className={val === 'X' ? 'text-cyan-400 drop-shadow' : val === 'O' ? 'text-rose-400 drop-shadow' : ''}>
                {val}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3">
        <span className="text-sm font-bold text-slate-200">
          {result
            ? `Player ${result.winner} Wins!`
            : isDraw
            ? "It's a Draw!"
            : mode === 'ai'
            ? 'Your Turn (X)'
            : `Turn: Player ${turn}`}
        </span>
        <button
          type="button"
          onClick={reset}
          className="px-4 py-2 rounded-xl bg-sky-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-sky-400"
        >
          <RotateCcw className="w-3.5 h-3.5" /> New Round
        </button>
      </div>
    </div>
  );
}

// ============================================================
// 7. CHESS vs AI (Legal Moves + King Check + Pawn Promotion)
// ============================================================
const PIECE_GLYPH: Record<string, string> = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
};

const PIECE_VAL: Record<string, number> = { P: 10, N: 30, B: 30, R: 50, Q: 90, K: 900 };

function initialChessBoard(): Array<Array<string | null>> {
  return [
    ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
    ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
    ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR'],
  ];
}

function rawMoves(board: Array<Array<string | null>>, r: number, c: number): Array<[number, number]> {
  const p = board[r][c];
  if (!p) return [];
  const color = p[0];
  const type = p[1];
  const moves: Array<[number, number]> = [];
  const inB = (nr: number, nc: number) => nr >= 0 && nr < 8 && nc >= 0 && nc < 8;

  const slide = (dirs: Array<[number, number]>) => {
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inB(nr, nc)) {
        const t = board[nr][nc];
        if (!t) moves.push([nr, nc]);
        else {
          if (t[0] !== color) moves.push([nr, nc]);
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  };

  if (type === 'P') {
    const d = color === 'w' ? -1 : 1;
    const startR = color === 'w' ? 6 : 1;
    if (inB(r + d, c) && !board[r + d][c]) {
      moves.push([r + d, c]);
      if (r === startR && !board[r + d * 2][c]) moves.push([r + d * 2, c]);
    }
    for (const dc of [-1, 1]) {
      if (inB(r + d, c + dc) && board[r + d][c + dc] && board[r + d][c + dc]![0] !== color) {
        moves.push([r + d, c + dc]);
      }
    }
  } else if (type === 'N') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (inB(nr, nc) && (!board[nr][nc] || board[nr][nc]![0] !== color)) moves.push([nr, nc]);
    }
  } else if (type === 'B') {
    slide([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  } else if (type === 'R') {
    slide([[-1, 0], [1, 0], [0, -1], [0, 1]]);
  } else if (type === 'Q') {
    slide([[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]);
  } else if (type === 'K') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inB(nr, nc) && (!board[nr][nc] || board[nr][nc]![0] !== color)) moves.push([nr, nc]);
      }
    }
  }
  return moves;
}

function isKingInCheck(board: Array<Array<string | null>>, color: 'w' | 'b'): boolean {
  let kr = -1;
  let kc = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === `${color}K`) { kr = r; kc = c; }
    }
  }
  if (kr === -1) return true;
  const opp = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.[0] === opp) {
        if (rawMoves(board, r, c).some(([mr, mc]) => mr === kr && mc === kc)) return true;
      }
    }
  }
  return false;
}

function applyChessMove(board: Array<Array<string | null>>, sr: number, sc: number, tr: number, tc: number) {
  const next = board.map((row) => [...row]);
  let piece = next[sr][sc];
  next[sr][sc] = null;
  if (piece === 'wP' && tr === 0) piece = 'wQ';
  if (piece === 'bP' && tr === 7) piece = 'bQ';
  next[tr][tc] = piece;
  return next;
}

function legalMovesFor(board: Array<Array<string | null>>, r: number, c: number): Array<[number, number]> {
  const p = board[r][c];
  if (!p) return [];
  const color = p[0] as 'w' | 'b';
  return rawMoves(board, r, c).filter(([tr, tc]) => !isKingInCheck(applyChessMove(board, r, c, tr, tc), color));
}

function allLegalMoves(board: Array<Array<string | null>>, color: 'w' | 'b') {
  const out: Array<{ sr: number; sc: number; tr: number; tc: number; capture: string | null }> = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.[0] !== color) continue;
      legalMovesFor(board, r, c).forEach(([tr, tc]) => {
        out.push({ sr: r, sc: c, tr, tc, capture: board[tr][tc] });
      });
    }
  }
  return out;
}

const FILES = 'abcdefgh';

export function ChessAiGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [board, setBoard] = useState(() => initialChessBoard());
  const [turn, setTurn] = useState<'w' | 'b'>('w');
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [statusText, setStatusText] = useState('Your Move (White)');
  const [over, setOver] = useState(false);
  const [started, setStarted] = useState(false);
  const aiTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
  }, []);

  const reset = () => {
    if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    setBoard(initialChessBoard());
    setTurn('w');
    setSelected(null);
    setLog([]);
    setStatusText('Your Move (White)');
    setOver(false);
    setStarted(false);
  };

  const validTargets = selected ? legalMovesFor(board, selected[0], selected[1]) : [];

  const handleSquare = (r: number, c: number) => {
    if (locked || over || turn !== 'w') return;
    if (!started) {
      setStarted(true);
      onGameStart();
    }

    if (selected && validTargets.some(([tr, tc]) => tr === r && tc === c)) {
      const [sr, sc] = selected;
      const cap = board[r][c];
      const next = applyChessMove(board, sr, sc, r, c);
      setBoard(next);
      setSelected(null);
      setLog((l) => [`${FILES[sc]}${8 - sr}→${FILES[c]}${8 - r}`, ...l].slice(0, 8));
      if (!muted) cap ? playScoreFx(false) : playMoveFx(false);

      const blackMoves = allLegalMoves(next, 'b');
      if (blackMoves.length === 0) {
        const check = isKingInCheck(next, 'b');
        setOver(true);
        setStatusText(check ? 'Checkmate! You Win!' : 'Stalemate!');
        if (check) {
          if (!muted) playWinFx(false);
          onGameEnd(500, 60, true);
        }
        return;
      }

      setTurn('b');
      setStatusText('AI Thinking...');
      aiTimerRef.current = window.setTimeout(() => {
        // Simple material + center evaluation AI
        let bestMove = blackMoves[0];
        let bestScoreVal = -9999;
        for (const m of blackMoves) {
          const capBonus = m.capture ? (PIECE_VAL[m.capture[1]] || 0) * 10 : 0;
          const centerBonus = (3.5 - Math.abs(m.tr - 3.5)) + (3.5 - Math.abs(m.tc - 3.5));
          const val = capBonus + centerBonus + Math.random() * 4;
          if (val > bestScoreVal) {
            bestScoreVal = val;
            bestMove = m;
          }
        }
        const aiNext = applyChessMove(next, bestMove.sr, bestMove.sc, bestMove.tr, bestMove.tc);
        setBoard(aiNext);
        setLog((l) => [`AI ${FILES[bestMove.sc]}${8 - bestMove.sr}→${FILES[bestMove.tc]}${8 - bestMove.tr}`, ...l].slice(0, 8));
        if (!muted) playMoveFx(false);
        const whiteMoves = allLegalMoves(aiNext, 'w');
        if (whiteMoves.length === 0) {
          const wCheck = isKingInCheck(aiNext, 'w');
          setOver(true);
          setStatusText(wCheck ? 'Checkmate! AI Wins' : 'Stalemate!');
          if (!muted) playGameOverFx(false);
        } else {
          setTurn('w');
          setStatusText(isKingInCheck(aiNext, 'w') ? 'Check! Your Move (White)' : 'Your Move (White)');
        }
      }, 420);
      return;
    }

    if (board[r][c]?.[0] === 'w') {
      setSelected([r, c]);
    } else {
      setSelected(null);
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full max-w-[420px] flex items-center justify-between bg-[#302219] border border-amber-600/35 text-amber-50 rounded-xl px-4 py-2 text-xs font-bold">
        <span>{statusText}</span>
        <div className="flex items-center gap-2">
          <span className="text-amber-300 font-mono-num">Best {bestScore}</span>
          <button
            type="button"
            onClick={reset}
            className="h-7 px-2.5 rounded-lg bg-amber-400 text-[#2b1202] font-bold text-xs cursor-pointer hover:bg-amber-300"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="w-full max-w-[420px] aspect-square rounded-2xl overflow-hidden border-[6px] border-[#5c3a21] shadow-2xl grid grid-cols-8">
        {board.map((row, r) =>
          row.map((piece, c) => {
            const dark = (r + c) % 2 === 1;
            const isSel = selected?.[0] === r && selected?.[1] === c;
            const isTarget = validTargets.some(([tr, tc]) => tr === r && tc === c);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleSquare(r, c)}
                className={`relative aspect-square flex items-center justify-center text-2xl sm:text-3xl transition-colors cursor-pointer ${
                  isSel
                    ? 'bg-[#e6c453]'
                    : dark
                    ? 'bg-[#b58863]'
                    : 'bg-[#f0d9b5]'
                }`}
              >
                {piece ? (
                  <span
                    className={`select-none leading-none drop-shadow ${
                      piece[0] === 'w' ? 'text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]' : 'text-[#1c1917]'
                    }`}
                  >
                    {PIECE_GLYPH[piece]}
                  </span>
                ) : null}
                {isTarget ? (
                  <span
                    className={`absolute rounded-full pointer-events-none ${
                      piece
                        ? 'inset-1 border-4 border-amber-500/80'
                        : 'w-3 h-3 bg-[#1c1917]/30'
                    }`}
                  />
                ) : null}
              </button>
            );
          })
        )}
      </div>

      {log.length > 0 ? (
        <div className="w-full max-w-[420px] flex flex-wrap gap-1.5 justify-center">
          {log.map((m, i) => (
            <span key={i} className="px-2 py-0.5 rounded bg-[#3b291e] text-amber-100 border border-amber-700/40 font-mono-num text-[11px] font-semibold">
              {m}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
