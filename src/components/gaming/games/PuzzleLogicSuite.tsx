import {
  Anchor,
  Award,
  Bomb,
  Coffee,
  Compass,
  Crown,
  Flame,
  Flag,
  Gem,
  Heart,
  Leaf,
  Moon,
  Play,
  RotateCcw,
  Star,
  Sun,
  Undo2,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  playGameOverFx,
  playMoveFx,
  playScoreFx,
  playTone,
  playWinFx,
} from '../../../lib/gameAudio.ts';
import type { SuiteGameProps } from './ActionArcadeSuite.tsx';

// ============================================================
// 1. 2048 PUZZLE
// ============================================================
const TILE_COLORS: Record<number, string> = {
  0: 'bg-[#d6c9b8]/55 text-transparent',
  2: 'bg-[#eee4da] text-[#5c5146]',
  4: 'bg-[#ede0c8] text-[#5c5146]',
  8: 'bg-[#f2b179] text-white',
  16: 'bg-[#f59563] text-white',
  32: 'bg-[#f67c5f] text-white',
  64: 'bg-[#f65e3b] text-white',
  128: 'bg-[#edcf72] text-white shadow-inner',
  256: 'bg-[#edcc61] text-white shadow-inner',
  512: 'bg-[#edc850] text-white shadow-md',
  1024: 'bg-[#edc53f] text-white shadow-md',
  2048: 'bg-gradient-to-br from-[#fde047] via-[#f59e0b] to-[#b45309] text-white shadow-lg ring-2 ring-[#fef08a]',
};

function spawn2048(board: number[]): number[] {
  const empty: number[] = [];
  board.forEach((v, i) => {
    if (v === 0) empty.push(i);
  });
  if (empty.length === 0) return board;
  const next = [...board];
  const idx = empty[Math.floor(Math.random() * empty.length)];
  next[idx] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideRowLeft(row: number[]): { out: number[]; gained: number; moved: boolean } {
  const filtered = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < filtered.length; i++) {
    if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
      const merged = filtered[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(filtered[i]);
    }
  }
  while (out.length < 4) out.push(0);
  const moved = out.some((v, idx) => v !== row[idx]);
  return { out, gained, moved };
}

function move2048(board: number[], dir: 'left' | 'right' | 'up' | 'down') {
  let next = [...board];
  let totalGained = 0;
  let anyMoved = false;

  const getLine = (i: number): number[] => {
    if (dir === 'left') return [next[i * 4], next[i * 4 + 1], next[i * 4 + 2], next[i * 4 + 3]];
    if (dir === 'right') return [next[i * 4 + 3], next[i * 4 + 2], next[i * 4 + 1], next[i * 4]];
    if (dir === 'up') return [next[i], next[i + 4], next[i + 8], next[i + 12]];
    return [next[i + 12], next[i + 8], next[i + 4], next[i]];
  };

  const setLine = (i: number, line: number[]) => {
    if (dir === 'left') {
      for (let c = 0; c < 4; c++) next[i * 4 + c] = line[c];
    } else if (dir === 'right') {
      for (let c = 0; c < 4; c++) next[i * 4 + (3 - c)] = line[c];
    } else if (dir === 'up') {
      for (let r = 0; r < 4; r++) next[r * 4 + i] = line[r];
    } else {
      for (let r = 0; r < 4; r++) next[(3 - r) * 4 + i] = line[r];
    }
  };

  for (let i = 0; i < 4; i++) {
    const res = slideRowLeft(getLine(i));
    if (res.moved) anyMoved = true;
    totalGained += res.gained;
    setLine(i, res.out);
  }

  return { next: anyMoved ? spawn2048(next) : board, gained: totalGained, moved: anyMoved };
}

function canMove2048(board: number[]): boolean {
  if (board.includes(0)) return true;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = board[r * 4 + c];
      if (c < 3 && board[r * 4 + c + 1] === v) return true;
      if (r < 3 && board[(r + 1) * 4 + c] === v) return true;
    }
  }
  return false;
}

export function Game2048({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [board, setBoard] = useState<number[]>(() =>
    spawn2048(spawn2048(Array(16).fill(0)))
  );
  const [prevState, setPrevState] = useState<{ board: number[]; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'over'>('playing');
  const [started, setStarted] = useState(false);
  const startTimeRef = useRef<number>(Date.now());
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const reset = useCallback(() => {
    const fresh = spawn2048(spawn2048(Array(16).fill(0)));
    setBoard(fresh);
    setPrevState(null);
    setScore(0);
    setStatus('playing');
    setStarted(false);
    startTimeRef.current = Date.now();
  }, []);

  const applyMove = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      if (locked || status === 'over') return;
      if (!started) {
        setStarted(true);
        startTimeRef.current = Date.now();
        onGameStart();
      }
      const { next, gained, moved } = move2048(board, dir);
      if (!moved) return;
      setPrevState({ board, score });
      const newScore = score + gained;
      setBoard(next);
      setScore(newScore);
      if (!muted) {
        if (gained > 0) playScoreFx(false);
        else playMoveFx(false);
      }
      const reached2048 = status === 'playing' && next.includes(2048);
      if (reached2048) {
        setStatus('won');
        if (!muted) playWinFx(false);
        const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        onGameEnd(newScore, dur, true);
      } else if (!canMove2048(next)) {
        setStatus('over');
        if (!muted) playGameOverFx(false);
        const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        onGameEnd(newScore, dur, false);
      }
    },
    [board, locked, muted, onGameEnd, onGameStart, score, started, status]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, 'left' | 'right' | 'up' | 'down'> = {
        ArrowLeft: 'left',
        ArrowRight: 'right',
        ArrowUp: 'up',
        ArrowDown: 'down',
        KeyA: 'left',
        KeyD: 'right',
        KeyW: 'up',
        KeyS: 'down',
      };
      const dir = map[e.code] || map[e.key];
      if (!dir) return;
      e.preventDefault();
      applyMove(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [applyMove]);

  const handleUndo = () => {
    if (!prevState) return;
    setBoard(prevState.board);
    setScore(prevState.score);
    setPrevState(null);
    setStatus('playing');
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[380px] flex items-center justify-between gap-2 bg-[#faf8ef] border border-[#d6c9b8] rounded-xl px-4 py-2.5 shadow-sm">
        <div>
          <span className="text-[11px] font-bold uppercase text-[#8f7a66] block">Score</span>
          <span className="font-mono-num text-xl font-extrabold text-[#5c5146]">{score}</span>
        </div>
        <div>
          <span className="text-[11px] font-bold uppercase text-[#8f7a66] block">Best</span>
          <span className="font-mono-num text-xl font-extrabold text-[#d97706]">
            {Math.max(bestScore, score)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!prevState}
            onClick={handleUndo}
            className="h-9 px-3 rounded-lg bg-[#ede0c8] text-xs font-bold text-[#5c5146] disabled:opacity-40 flex items-center gap-1 cursor-pointer hover:bg-[#e5d2b3]"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={reset}
            className="h-9 px-3 rounded-lg bg-[#8f7a66] text-white text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-[#6e5d4e]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>
      </div>

      <div
        className="relative w-full max-w-[380px] aspect-square rounded-2xl bg-[#9e8e7b] p-3 grid grid-cols-4 gap-2.5 shadow-lg select-none touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) applyMove(dx > 0 ? 'right' : 'left');
          else applyMove(dy > 0 ? 'down' : 'up');
        }}
      >
        {board.map((val, i) => (
          <div
            key={i}
            className={`rounded-xl flex items-center justify-center font-display font-extrabold transition-all duration-100 ${
              TILE_COLORS[val] || 'bg-[#3c3a32] text-[#f9f6f2]'
            } ${val >= 1024 ? 'text-xl sm:text-2xl' : val >= 128 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'}`}
          >
            {val > 0 ? val : ''}
          </div>
        ))}

        {status === 'over' || status === 'won' ? (
          <div className="absolute inset-0 rounded-2xl bg-[#3c3a32]/84 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-white p-4 gb-game-fade-in">
            <h3 className="font-display text-2xl font-extrabold text-[#fde047]">
              {status === 'won' ? 'You reached 2048!' : 'No More Moves'}
            </h3>
            <p className="font-mono-num text-base">Final Score: {score}</p>
            <div className="flex gap-2">
              {status === 'won' ? (
                <button
                  type="button"
                  onClick={() => setStatus('playing')}
                  className="px-4 py-2 rounded-xl bg-white text-[#3c3a32] text-sm font-bold cursor-pointer"
                >
                  Keep Playing
                </button>
              ) : null}
              <button
                type="button"
                onClick={reset}
                className="px-5 py-2 rounded-xl bg-[#f59e0b] text-white text-sm font-bold cursor-pointer hover:bg-[#d97706]"
              >
                Play Again
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <p className="text-xs text-[#776e65] text-center">
        Swipe on the board, use Arrow Keys, or tap the Mobile D-Pad in Full Screen.
      </p>
    </div>
  );
}

// ============================================================
// 2. TETRIS CLASSIC
// ============================================================
const TETRO_SHAPES = [
  { shape: [[1, 1, 1, 1]], color: '#06B6D4' }, // I
  { shape: [[1, 1], [1, 1]], color: '#FACC15' }, // O
  { shape: [[0, 1, 0], [1, 1, 1]], color: '#A855F7' }, // T
  { shape: [[1, 0, 0], [1, 1, 1]], color: '#3B82F6' }, // J
  { shape: [[0, 0, 1], [1, 1, 1]], color: '#F97316' }, // L
  { shape: [[0, 1, 1], [1, 1, 0]], color: '#10B981' }, // S
  { shape: [[1, 1, 0], [0, 1, 1]], color: '#F43F5E' }, // Z
];

function rotateMatrix(m: number[][]): number[][] {
  const rows = m.length;
  const cols = m[0].length;
  const res: number[][] = [];
  for (let c = 0; c < cols; c++) {
    const newRow: number[] = [];
    for (let r = rows - 1; r >= 0; r--) newRow.push(m[r][c]);
    res.push(newRow);
  }
  return res;
}

export function TetrisClassicGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const COLS = 10;
  const ROWS = 20;
  const CELL = 22;

  const stateRef = useRef({
    grid: Array.from({ length: ROWS }, () => Array<string>(COLS).fill('')),
    cur: { shape: TETRO_SHAPES[0].shape, color: TETRO_SHAPES[0].color, x: 3, y: 0 },
    next: TETRO_SHAPES[1],
    score: 0,
    lines: 0,
    level: 1,
    dropTimer: 0,
    lastTs: 0,
    startTime: 0,
    running: false,
  });

  const pickPiece = () => {
    const def = TETRO_SHAPES[Math.floor(Math.random() * TETRO_SHAPES.length)];
    return { shape: def.shape.map((r) => [...r]), color: def.color };
  };

  const collides = useCallback((shape: number[][], px: number, py: number) => {
    const g = stateRef.current.grid;
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = px + c;
        const ny = py + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && g[ny][nx]) return true;
      }
    }
    return false;
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    ctx.fillStyle = '#090d24';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle neon grid lines
    ctx.strokeStyle = 'rgba(56,189,248,0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, ROWS * CELL);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(COLS * CELL, y * CELL);
      ctx.stroke();
    }

    const drawCell = (x: number, y: number, color: string, ghost = false) => {
      const px = x * CELL;
      const py = y * CELL;
      if (ghost) {
        ctx.strokeStyle = 'rgba(56,189,248,0.45)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 2, py + 2, CELL - 4, CELL - 4);
        return;
      }
      ctx.fillStyle = color;
      ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(px + 1, py + 1, CELL - 2, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(px + 1, py + CELL - 5, CELL - 2, 4);
    };

    // Locked blocks
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (s.grid[r][c]) drawCell(c, r, s.grid[r][c]);
      }
    }

    // Ghost drop preview
    let ghostY = s.cur.y;
    while (!collides(s.cur.shape, s.cur.x, ghostY + 1)) ghostY++;
    for (let r = 0; r < s.cur.shape.length; r++) {
      for (let c = 0; c < s.cur.shape[r].length; c++) {
        if (s.cur.shape[r][c] && ghostY + r >= 0) {
          drawCell(s.cur.x + c, ghostY + r, s.cur.color, true);
        }
      }
    }

    // Active piece
    for (let r = 0; r < s.cur.shape.length; r++) {
      for (let c = 0; c < s.cur.shape[r].length; c++) {
        if (s.cur.shape[r][c] && s.cur.y + r >= 0) {
          drawCell(s.cur.x + c, s.cur.y + r, s.cur.color);
        }
      }
    }

    // Next piece preview sidebar inside canvas
    const sideX = COLS * CELL + 12;
    ctx.fillStyle = '#05081a';
    ctx.fillRect(COLS * CELL, 0, canvas.width - COLS * CELL, canvas.height);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('NEXT', sideX, 24);
    s.next.shape.forEach((row, r) => {
      row.forEach((v, c) => {
        if (!v) return;
        const bx = sideX + c * 16;
        const by = 36 + r * 16;
        ctx.fillStyle = s.next.color;
        ctx.fillRect(bx, by, 14, 14);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(bx, by, 14, 3);
      });
    });

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('SCORE', sideX, 130);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(String(s.score), sideX, 148);

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('LINES', sideX, 185);
    ctx.fillStyle = '#4ADE80';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(String(s.lines), sideX, 203);

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('LEVEL', sideX, 240);
    ctx.fillStyle = '#FFD43B';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(String(s.level), sideX, 258);
  }, [collides]);

  const finishGame = useCallback(() => {
    const s = stateRef.current;
    s.running = false;
    setStatus('over');
    if (!mutedRef.current) playGameOverFx(false);
    const dur = Math.max(1, Math.round((Date.now() - s.startTime) / 1000));
    onGameEnd(s.score, dur, false);
  }, [onGameEnd]);

  const lockPiece = useCallback(() => {
    const s = stateRef.current;
    s.cur.shape.forEach((row, r) => {
      row.forEach((v, c) => {
        if (v && s.cur.y + r >= 0) {
          s.grid[s.cur.y + r][s.cur.x + c] = s.cur.color;
        }
      });
    });

    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (s.grid[r].every((c) => c !== '')) {
        s.grid.splice(r, 1);
        s.grid.unshift(Array<string>(COLS).fill(''));
        cleared++;
        r++;
      }
    }
    if (cleared > 0) {
      const pts = [0, 100, 300, 500, 800][cleared] || cleared * 250;
      s.score += pts * s.level;
      s.lines += cleared;
      s.level = 1 + Math.floor(s.lines / 8);
      setScore(s.score);
      setLines(s.lines);
      setLevel(s.level);
      if (!mutedRef.current) playScoreFx(false);
    }

    const next = s.next;
    s.next = pickPiece();
    s.cur = {
      shape: next.shape.map((r) => [...r]),
      color: next.color,
      x: Math.floor((COLS - next.shape[0].length) / 2),
      y: 0,
    };
    if (collides(s.cur.shape, s.cur.x, s.cur.y)) {
      finishGame();
    }
  }, [collides, finishGame]);

  const start = useCallback(() => {
    if (locked) return;
    const s = stateRef.current;
    s.grid = Array.from({ length: ROWS }, () => Array<string>(COLS).fill(''));
    const first = pickPiece();
    s.cur = {
      shape: first.shape,
      color: first.color,
      x: Math.floor((COLS - first.shape[0].length) / 2),
      y: 0,
    };
    s.next = pickPiece();
    s.score = 0;
    s.lines = 0;
    s.level = 1;
    s.dropTimer = 0;
    s.lastTs = performance.now();
    s.startTime = Date.now();
    s.running = true;
    setScore(0);
    setLines(0);
    setLevel(1);
    setStatus('playing');
    onGameStart();
    draw();
  }, [draw, locked, onGameStart]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    if (status !== 'playing') return;
    let raf = 0;
    const loop = (ts: number) => {
      const s = stateRef.current;
      if (!s.running) return;
      const dt = Math.min(80, ts - s.lastTs);
      s.lastTs = ts;
      const interval = Math.max(120, 680 - (s.level - 1) * 55);
      s.dropTimer += dt;
      if (s.dropTimer >= interval) {
        s.dropTimer = 0;
        if (!collides(s.cur.shape, s.cur.x, s.cur.y + 1)) {
          s.cur.y++;
        } else {
          lockPiece();
        }
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [collides, draw, lockPiece, status]);

  useEffect(() => {
    if (status !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (!s.running) return;
      if (e.code === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        if (!collides(s.cur.shape, s.cur.x - 1, s.cur.y)) {
          s.cur.x--;
          if (!mutedRef.current) playMoveFx(false);
        }
      } else if (e.code === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        if (!collides(s.cur.shape, s.cur.x + 1, s.cur.y)) {
          s.cur.x++;
          if (!mutedRef.current) playMoveFx(false);
        }
      } else if (e.code === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        if (!collides(s.cur.shape, s.cur.x, s.cur.y + 1)) {
          s.cur.y++;
          s.score += 1;
          setScore(s.score);
        } else {
          lockPiece();
        }
      } else if (e.code === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        const rot = rotateMatrix(s.cur.shape);
        if (!collides(rot, s.cur.x, s.cur.y)) s.cur.shape = rot;
        else if (!collides(rot, s.cur.x - 1, s.cur.y)) {
          s.cur.x--;
          s.cur.shape = rot;
        } else if (!collides(rot, s.cur.x + 1, s.cur.y)) {
          s.cur.x++;
          s.cur.shape = rot;
        }
        if (!mutedRef.current) playTone(520, 0.04, 'triangle');
      } else if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        while (!collides(s.cur.shape, s.cur.x, s.cur.y + 1)) {
          s.cur.y++;
          s.score += 2;
        }
        setScore(s.score);
        lockPiece();
        if (!mutedRef.current) playTone(260, 0.08, 'square');
      }
      draw();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [collides, draw, lockPiece, status]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative rounded-2xl overflow-hidden border-2 border-indigo-400/50 shadow-2xl bg-[#05081a]">
        <canvas
          ref={canvasRef}
          width={COLS * CELL + 92}
          height={ROWS * CELL}
          className="block max-w-full h-auto max-h-[62vh]"
        />
        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#05081a]/84 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-white p-5 text-center gb-game-fade-in">
            <h3 className="font-display text-2xl font-extrabold text-cyan-300 drop-shadow">
              {status === 'over' ? 'Stack Overflow!' : 'Tetris Classic'}
            </h3>
            <p className="text-xs text-slate-200">
              {status === 'over'
                ? `Score: ${score} · Lines: ${lines} · Best: ${Math.max(bestScore, score)}`
                : 'Rotate pieces, clear full rows, and use ghost preview to land perfectly.'}
            </p>
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 text-white font-extrabold text-sm shadow-lg hover:scale-105 transition-transform cursor-pointer"
            >
              {status === 'over' ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{status === 'over' ? 'Play Again' : 'START TETRIS'}</span>
            </button>
          </div>
        ) : null}
      </div>
      <div className="text-xs text-slate-400 font-mono-num">
        Score: {score} · Lines: {lines} · Level: {level} · Best: {Math.max(bestScore, score)}
      </div>
    </div>
  );
}

// ============================================================
// 3. WOOD BLOCK PUZZLE (8x8)
// ============================================================
const WOOD_SHAPES: number[][][] = [
  [[1]],
  [[1, 1]],
  [[1], [1]],
  [[1, 1, 1]],
  [[1], [1], [1]],
  [[1, 1], [1, 1]],
  [[1, 1, 1], [0, 1, 0]],
  [[1, 0], [1, 0], [1, 1]],
  [[1, 1], [1, 0]],
  [[1, 1, 1, 1]],
  [[1, 1, 0], [0, 1, 1]],
  [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
];

function randomWoodTray() {
  return Array.from({ length: 3 }, () => ({
    shape: WOOD_SHAPES[Math.floor(Math.random() * WOOD_SHAPES.length)],
    used: false,
  }));
}

function canPlaceWood(grid: number[][], shape: number[][], r0: number, c0: number): boolean {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      if (r0 + r >= 8 || c0 + c >= 8 || r0 + r < 0 || c0 + c < 0) return false;
      if (grid[r0 + r][c0 + c] !== 0) return false;
    }
  }
  return true;
}

function anyWoodMoveLeft(grid: number[][], tray: Array<{ shape: number[][]; used: boolean }>): boolean {
  for (const p of tray) {
    if (p.used) continue;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (canPlaceWood(grid, p.shape, r, c)) return true;
      }
    }
  }
  return false;
}

export function WoodBlockPuzzleGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [grid, setGrid] = useState<number[][]>(() => Array.from({ length: 8 }, () => Array(8).fill(0)));
  const [tray, setTray] = useState(() => randomWoodTray());
  const [selected, setSelected] = useState<number | null>(0);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<'playing' | 'over'>('playing');
  const [started, setStarted] = useState(false);
  const startRef = useRef(Date.now());

  const reset = () => {
    setGrid(Array.from({ length: 8 }, () => Array(8).fill(0)));
    setTray(randomWoodTray());
    setSelected(0);
    setScore(0);
    setStatus('playing');
    setStarted(false);
    startRef.current = Date.now();
  };

  const placeAt = (r0: number, c0: number) => {
    if (locked || status === 'over' || selected === null) return;
    const piece = tray[selected];
    if (!piece || piece.used || !canPlaceWood(grid, piece.shape, r0, c0)) return;
    if (!started) {
      setStarted(true);
      startRef.current = Date.now();
      onGameStart();
    }

    const nextGrid = grid.map((row) => [...row]);
    let blocks = 0;
    piece.shape.forEach((row, r) => {
      row.forEach((v, c) => {
        if (v) {
          nextGrid[r0 + r][c0 + c] = 1;
          blocks++;
        }
      });
    });

    const fullRows: number[] = [];
    const fullCols: number[] = [];
    for (let r = 0; r < 8; r++) {
      if (nextGrid[r].every((v) => v === 1)) fullRows.push(r);
    }
    for (let c = 0; c < 8; c++) {
      if (nextGrid.every((row) => row[c] === 1)) fullCols.push(c);
    }
    fullRows.forEach((r) => nextGrid[r].fill(0));
    fullCols.forEach((c) => nextGrid.forEach((row) => (row[c] = 0)));

    const clearedLines = fullRows.length + fullCols.length;
    const gained = blocks * 2 + clearedLines * clearedLines * 20;
    const newScore = score + gained;
    if (!muted) {
      if (clearedLines > 0) playScoreFx(false);
      else playMoveFx(false);
    }

    let nextTray = tray.map((p, i) => (i === selected ? { ...p, used: true } : p));
    if (nextTray.every((p) => p.used)) {
      nextTray = randomWoodTray();
    }

    setGrid(nextGrid);
    setTray(nextTray);
    setScore(newScore);
    const nextIdx = nextTray.findIndex((p) => !p.used);
    setSelected(nextIdx >= 0 ? nextIdx : null);

    if (!anyWoodMoveLeft(nextGrid, nextTray)) {
      setStatus('over');
      if (!muted) playGameOverFx(false);
      const dur = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
      onGameEnd(newScore, dur, false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[360px] flex items-center justify-between bg-[#fef3c7] border border-[#b45309]/30 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase text-[#78350f]/70 block">Score</span>
            <span className="font-mono-num text-xl font-bold text-[#451a03]">{score}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-[#78350f]/70 block">Best</span>
            <span className="font-mono-num text-xl font-bold text-[#b45309]">
              {Math.max(bestScore, score)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={reset}
          className="h-9 px-3 rounded-lg bg-[#92400e] text-white text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-[#451a03]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      <div className="relative w-full max-w-[360px] aspect-square rounded-2xl bg-[#5c3a21] p-2.5 grid grid-cols-8 gap-1 shadow-xl">
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => placeAt(r, c)}
              className={`rounded-md transition-all cursor-pointer ${
                cell
                  ? 'bg-gradient-to-br from-[#fbbf24] via-[#d97706] to-[#92400e] shadow-inner border border-[#fef3c7]/40'
                  : 'bg-[#7c5132]/65 hover:bg-[#a16c44]/75'
              }`}
              aria-label={`Row ${r + 1} Column ${c + 1}`}
            />
          ))
        )}
        {status === 'over' ? (
          <div className="absolute inset-0 rounded-2xl bg-[#3d210a]/88 flex flex-col items-center justify-center gap-3 text-white p-4">
            <h3 className="font-display text-2xl font-extrabold text-amber-300">Board Full!</h3>
            <p className="font-mono-num">Score: {score}</p>
            <button
              type="button"
              onClick={reset}
              className="px-5 py-2 rounded-xl bg-amber-400 text-[#3d210a] font-extrabold text-sm cursor-pointer hover:bg-amber-300"
            >
              Play Again
            </button>
          </div>
        ) : null}
      </div>

      <div className="w-full max-w-[360px] grid grid-cols-3 gap-2.5">
        {tray.map((piece, idx) => (
          <button
            key={idx}
            type="button"
            disabled={piece.used}
            onClick={() => setSelected(idx)}
            className={`min-h-[82px] rounded-xl p-2 flex items-center justify-center border-2 transition-all cursor-pointer ${
              piece.used
                ? 'opacity-20 bg-[#f5e7d0] border-transparent cursor-default'
                : selected === idx
                ? 'bg-[#fef3c7] border-[#d97706] ring-2 ring-amber-400/50 shadow-md scale-[1.03]'
                : 'bg-[#f5e7d0] border-[#b45309]/25 hover:border-[#b45309]/60'
            }`}
          >
            <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${piece.shape[0].length}, 12px)` }}>
              {piece.shape.flatMap((row, r) =>
                row.map((v, c) => (
                  <div
                    key={`${r}-${c}`}
                    className={`w-3 h-3 rounded-sm ${
                      v ? 'bg-gradient-to-br from-[#fbbf24] to-[#b45309]' : 'bg-transparent'
                    }`}
                  />
                ))
              )}
            </div>
          </button>
        ))}
      </div>
      <p className="text-xs text-amber-200/80">
        Select a block below, then tap its top-left square on the 8×8 wooden board.
      </p>
    </div>
  );
}

// ============================================================
// 4. MEMORY CARD MATCH
// ============================================================
const MEMORY_ICONS = [
  { id: 'crown', Icon: Crown, color: 'text-amber-500' },
  { id: 'gem', Icon: Gem, color: 'text-cyan-500' },
  { id: 'flame', Icon: Flame, color: 'text-rose-500' },
  { id: 'star', Icon: Star, color: 'text-yellow-500' },
  { id: 'heart', Icon: Heart, color: 'text-pink-500' },
  { id: 'leaf', Icon: Leaf, color: 'text-emerald-600' },
  { id: 'sun', Icon: Sun, color: 'text-orange-500' },
  { id: 'moon', Icon: Moon, color: 'text-indigo-500' },
];

function buildMemoryDeck() {
  const deck = [...MEMORY_ICONS, ...MEMORY_ICONS].map((item, idx) => ({
    uid: `${item.id}-${idx}`,
    pairId: item.id,
    Icon: item.Icon,
    color: item.color,
    matched: false,
  }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function MemoryCardGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [deck, setDeck] = useState(() => buildMemoryDeck());
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [started, setStarted] = useState(false);
  const [won, setWon] = useState(false);
  const lockRef = useRef(false);

  useEffect(() => {
    if (!started || won) return;
    const t = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [started, won]);

  const reset = () => {
    setDeck(buildMemoryDeck());
    setFlipped([]);
    setMoves(0);
    setElapsed(0);
    setStarted(false);
    setWon(false);
    lockRef.current = false;
  };

  const flipCard = (idx: number) => {
    if (locked || won || lockRef.current || flipped.includes(idx) || deck[idx].matched) return;
    if (!started) {
      setStarted(true);
      onGameStart();
    }
    if (!muted) playMoveFx(false);
    const nextFlipped = [...flipped, idx];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      const [a, b] = nextFlipped;
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      if (deck[a].pairId === deck[b].pairId) {
        const nextDeck = deck.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
        setDeck(nextDeck);
        setFlipped([]);
        if (!muted) playScoreFx(false);
        if (nextDeck.every((c) => c.matched)) {
          setWon(true);
          if (!muted) playWinFx(false);
          const score = Math.max(100, 1200 - nextMoves * 25 - elapsed * 4);
          onGameEnd(score, Math.max(1, elapsed), true);
        }
      } else {
        lockRef.current = true;
        window.setTimeout(() => {
          setFlipped([]);
          lockRef.current = false;
        }, 650);
      }
    }
  };

  const liveScore = won ? Math.max(100, 1200 - moves * 25 - elapsed * 4) : 0;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[380px] flex items-center justify-between bg-[#1e2352] border border-indigo-400/35 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-4 text-xs font-semibold text-indigo-100">
          <span>
            Moves: <strong className="font-mono-num text-base text-white">{moves}</strong>
          </span>
          <span>
            Time: <strong className="font-mono-num text-base text-white">{elapsed}s</strong>
          </span>
          <span>
            Best: <strong className="font-mono-num text-base text-amber-300">{Math.max(bestScore, liveScore)}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={reset}
          className="h-9 px-3 rounded-lg bg-indigo-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-indigo-400"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Shuffle</span>
        </button>
      </div>

      <div className="w-full max-w-[380px] grid grid-cols-4 gap-2.5">
        {deck.map((card, i) => {
          const open = card.matched || flipped.includes(i);
          const Icon = card.Icon;
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => flipCard(i)}
              className={`aspect-square rounded-2xl flex items-center justify-center transition-all duration-150 cursor-pointer shadow-md ${
                card.matched
                  ? 'bg-emerald-50 border-2 border-emerald-400 scale-[0.97]'
                  : open
                  ? 'bg-[#fffdf6] border-2 border-amber-400 shadow-lg'
                  : 'bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-900 text-amber-300 border-2 border-amber-300/40 hover:scale-[1.03]'
              }`}
            >
              {open ? <Icon className={`w-8 h-8 ${card.color}`} /> : <Zap className="w-6 h-6 opacity-80" />}
            </button>
          );
        })}
      </div>

      {won ? (
        <div className="px-5 py-3 rounded-xl bg-indigo-950 border border-amber-400/50 text-white text-sm font-bold flex items-center gap-3">
          <Award className="w-5 h-5 text-amber-300" />
          <span>Cleared in {moves} moves ({elapsed}s) · Score {liveScore}!</span>
        </div>
      ) : null}
    </div>
  );
}

// ============================================================
// 5. WATER SORT PUZZLE
// ============================================================
const WATER_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#06b6d4'];

function generateWaterLevel(level: number): string[][] {
  const numColors = Math.min(WATER_COLORS.length, 3 + Math.min(3, Math.floor((level + 1) / 2)));
  const pool: string[] = [];
  for (let c = 0; c < numColors; c++) {
    for (let k = 0; k < 4; k++) pool.push(WATER_COLORS[c]);
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const tubes: string[][] = [];
  for (let i = 0; i < numColors; i++) {
    tubes.push(pool.slice(i * 4, i * 4 + 4));
  }
  tubes.push([], []);
  return tubes;
}

export function WaterSortGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [level, setLevel] = useState(1);
  const [tubes, setTubes] = useState<string[][]>(() => generateWaterLevel(1));
  const [history, setHistory] = useState<string[][][]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const [score, setScore] = useState(0);
  const [won, setWon] = useState(false);
  const [started, setStarted] = useState(false);
  const startRef = useRef(Date.now());

  const checkWon = (next: string[][]) =>
    next.every((t) => t.length === 0 || (t.length === 4 && t.every((c) => c === t[0])));

  const loadLevel = (lvl: number, keepScore = false) => {
    setLevel(lvl);
    setTubes(generateWaterLevel(lvl));
    setHistory([]);
    setSelected(null);
    setMoves(0);
    if (!keepScore) setScore(0);
    setWon(false);
  };

  const tapTube = (idx: number) => {
    if (locked || won) return;
    if (!started) {
      setStarted(true);
      startRef.current = Date.now();
      onGameStart();
    }
    if (selected === null) {
      if (tubes[idx].length > 0) setSelected(idx);
      return;
    }
    if (selected === idx) {
      setSelected(null);
      return;
    }
    const src = tubes[selected];
    const dst = tubes[idx];
    const topColor = src[src.length - 1];
    if (dst.length >= 4 || (dst.length > 0 && dst[dst.length - 1] !== topColor)) {
      setSelected(src.length > 0 && dst.length > 0 ? idx : null);
      return;
    }

    const next = tubes.map((t) => [...t]);
    let poured = 0;
    while (
      next[selected].length > 0 &&
      next[selected][next[selected].length - 1] === topColor &&
      next[idx].length < 4
    ) {
      next[idx].push(next[selected].pop()!);
      poured++;
    }
    if (poured > 0) {
      setHistory((h) => [...h, tubes]);
      setTubes(next);
      setMoves((m) => m + 1);
      setSelected(null);
      if (!muted) playTone(380 + poured * 60, 0.1, 'sine');
      if (checkWon(next)) {
        setWon(true);
        const pts = Math.max(100, 350 + level * 80 - moves * 5);
        const total = score + pts;
        setScore(total);
        if (!muted) playWinFx(false);
        const dur = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
        onGameEnd(total, dur, true);
      }
    }
  };

  const undo = () => {
    if (history.length === 0) return;
    setTubes(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[460px] flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-sky-400/35 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-3 text-xs font-semibold text-sky-100">
          <span>Level <strong className="font-mono-num text-base text-white">{level}</strong></span>
          <span>Moves <strong className="font-mono-num text-base text-white">{moves}</strong></span>
          <span>Best <strong className="font-mono-num text-base text-sky-300">{Math.max(bestScore, score)}</strong></span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={history.length === 0}
            onClick={undo}
            className="h-9 px-3 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 text-xs font-bold disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </button>
          <button
            type="button"
            onClick={() => loadLevel(level, true)}
            className="h-9 px-3 rounded-lg bg-sky-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-sky-400"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      <div className="w-full max-w-[480px] rounded-2xl bg-gradient-to-b from-slate-900 via-[#101828] to-slate-950 border border-sky-500/25 p-5 sm:p-6 flex flex-wrap items-end justify-center gap-4 sm:gap-5 min-h-[240px]">
        {tubes.map((tube, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => tapTube(idx)}
            className={`relative w-12 sm:w-14 h-36 sm:h-40 rounded-b-3xl rounded-t-md border-2 bg-white/10 backdrop-blur-sm p-1 flex flex-col-reverse gap-0.5 transition-all cursor-pointer ${
              selected === idx
                ? '-translate-y-4 border-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.65)]'
                : 'border-white/55 hover:border-white'
            }`}
          >
            {tube.map((color, li) => (
              <div
                key={li}
                className="w-full h-1/4 rounded-md shadow-inner transition-all"
                style={{
                  backgroundColor: color,
                  borderBottomLeftRadius: li === 0 ? '18px' : undefined,
                  borderBottomRightRadius: li === 0 ? '18px' : undefined,
                }}
              />
            ))}
          </button>
        ))}
      </div>

      {won ? (
        <button
          type="button"
          onClick={() => loadLevel(level + 1, true)}
          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 text-white font-extrabold text-sm cursor-pointer shadow-lg hover:scale-105 transition-transform"
        >
          Level {level} Complete! Next Level →
        </button>
      ) : null}
    </div>
  );
}

// ============================================================
// 6. MINESWEEPER (9x9)
// ============================================================
const MINE_SIZE = 9;
const MINE_COUNT = 10;

interface MineCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adj: number;
}

function createEmptyMineGrid(): MineCell[][] {
  return Array.from({ length: MINE_SIZE }, () =>
    Array.from({ length: MINE_SIZE }, () => ({ mine: false, revealed: false, flagged: false, adj: 0 }))
  );
}

function populateMines(safeR: number, safeC: number): MineCell[][] {
  const g = createEmptyMineGrid();
  let placed = 0;
  while (placed < MINE_COUNT) {
    const r = Math.floor(Math.random() * MINE_SIZE);
    const c = Math.floor(Math.random() * MINE_SIZE);
    if (g[r][c].mine || (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1)) continue;
    g[r][c].mine = true;
    placed++;
  }
  for (let r = 0; r < MINE_SIZE; r++) {
    for (let c = 0; c < MINE_SIZE; c++) {
      if (g[r][c].mine) continue;
      let cnt = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < MINE_SIZE && nc >= 0 && nc < MINE_SIZE && g[nr][nc].mine) cnt++;
        }
      }
      g[r][c].adj = cnt;
    }
  }
  return g;
}

const ADJ_COLORS = ['', 'text-blue-700', 'text-emerald-700', 'text-red-600', 'text-indigo-800', 'text-rose-800', 'text-cyan-800', 'text-slate-900', 'text-slate-600'];

export function MinesweeperGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [grid, setGrid] = useState<MineCell[][]>(() => createEmptyMineGrid());
  const [initialized, setInitialized] = useState(false);
  const [flagMode, setFlagMode] = useState(false);
  const [status, setStatus] = useState<'playing' | 'won' | 'over'>('playing');
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!initialized || status !== 'playing') return;
    const t = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [initialized, status]);

  const reset = () => {
    setGrid(createEmptyMineGrid());
    setInitialized(false);
    setStatus('playing');
    setElapsed(0);
    setFlagMode(false);
  };

  const reveal = (r0: number, c0: number) => {
    if (locked || status !== 'playing') return;
    let cur = grid.map((row) => row.map((cell) => ({ ...cell })));
    if (flagMode) {
      if (!cur[r0][c0].revealed) cur[r0][c0].flagged = !cur[r0][c0].flagged;
      setGrid(cur);
      if (!muted) playMoveFx(false);
      return;
    }
    if (cur[r0][c0].flagged || cur[r0][c0].revealed) return;
    if (!initialized) {
      cur = populateMines(r0, c0);
      setInitialized(true);
      onGameStart();
    }
    if (cur[r0][c0].mine) {
      cur.forEach((row) => row.forEach((c) => { if (c.mine) c.revealed = true; }));
      setGrid(cur);
      setStatus('over');
      if (!muted) playGameOverFx(false);
      onGameEnd(0, Math.max(1, elapsed), false);
      return;
    }

    const q: Array<[number, number]> = [[r0, c0]];
    while (q.length) {
      const [r, c] = q.pop()!;
      if (cur[r][c].revealed || cur[r][c].flagged) continue;
      cur[r][c].revealed = true;
      if (cur[r][c].adj === 0) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < MINE_SIZE && nc >= 0 && nc < MINE_SIZE && !cur[nr][nc].revealed) {
              q.push([nr, nc]);
            }
          }
        }
      }
    }

    const safeLeft = cur.flat().filter((c) => !c.mine && !c.revealed).length;
    setGrid(cur);
    if (!muted) playTone(560, 0.04, 'triangle');
    if (safeLeft === 0) {
      setStatus('won');
      const score = Math.max(200, 1000 - elapsed * 4);
      if (!muted) playWinFx(false);
      onGameEnd(score, Math.max(1, elapsed), true);
    }
  };

  const flagsUsed = grid.flat().filter((c) => c.flagged).length;

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="w-full max-w-[380px] flex items-center justify-between bg-slate-800 border border-slate-600 rounded-xl px-3.5 py-2.5 shadow-sm">
        <div className="flex items-center gap-3 text-xs font-bold text-slate-100 font-mono-num">
          <span className="inline-flex items-center gap-1"><Bomb className="w-4 h-4 text-rose-400" /> {MINE_COUNT - flagsUsed}</span>
          <span>{elapsed}s</span>
          <span className="text-sky-300">Best {bestScore}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFlagMode((v) => !v)}
            className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer border ${
              flagMode
                ? 'bg-red-600 text-white border-red-500'
                : 'bg-slate-200 text-slate-900 border-slate-300'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{flagMode ? 'Flag ON' : 'Dig'}</span>
          </button>
          <button
            type="button"
            onClick={reset}
            className="h-9 px-3 rounded-lg bg-sky-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-sky-500"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="w-full max-w-[380px] aspect-square rounded-2xl bg-slate-500 border-4 border-slate-400 p-2 grid grid-cols-9 gap-1 shadow-xl">
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => reveal(r, c)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!cell.revealed && status === 'playing') {
                  const next = grid.map((rw) => rw.map((cl) => ({ ...cl })));
                  next[r][c].flagged = !next[r][c].flagged;
                  setGrid(next);
                }
              }}
              className={`rounded-sm text-xs sm:text-sm font-extrabold flex items-center justify-center transition-colors cursor-pointer ${
                cell.revealed
                  ? cell.mine
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-200 text-slate-900 shadow-inner'
                  : 'bg-slate-300 hover:bg-slate-100 border-t-2 border-l-2 border-white border-b-2 border-r-2 border-b-slate-600 border-r-slate-600'
              }`}
            >
              {cell.revealed ? (
                cell.mine ? (
                  <Bomb className="w-4 h-4" />
                ) : cell.adj > 0 ? (
                  <span className={ADJ_COLORS[cell.adj]}>{cell.adj}</span>
                ) : null
              ) : cell.flagged ? (
                <Flag className="w-3.5 h-3.5 text-red-600 fill-current" />
              ) : null}
            </button>
          ))
        )}
      </div>

      {status !== 'playing' ? (
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm font-bold">
          <span>{status === 'won' ? 'Field Cleared!' : 'Boom! Hit a Mine'}</span>
          <button
            type="button"
            onClick={reset}
            className="px-3 py-1 rounded-lg bg-red-500 text-white text-xs font-bold cursor-pointer hover:bg-red-400"
          >
            New Board
          </button>
        </div>
      ) : null}
    </div>
  );
}

// ============================================================
// 7. CANDY MATCH (6x6 Match-3)
// ============================================================
const CANDY_DEFS = [
  { bg: 'bg-rose-500', icon: Heart },
  { bg: 'bg-amber-400', icon: Star },
  { bg: 'bg-emerald-500', icon: Leaf },
  { bg: 'bg-sky-500', icon: Gem },
  { bg: 'bg-violet-500', icon: Crown },
  { bg: 'bg-orange-500', icon: Coffee },
];

const CANDY_N = 6;
function makeCandyGrid(): number[][] {
  const g: number[][] = [];
  for (let r = 0; r < CANDY_N; r++) {
    const row: number[] = [];
    for (let c = 0; c < CANDY_N; c++) {
      let pick = Math.floor(Math.random() * CANDY_DEFS.length);
      while (
        (c >= 2 && row[c - 1] === pick && row[c - 2] === pick) ||
        (r >= 2 && g[r - 1][c] === pick && g[r - 2][c] === pick)
      ) {
        pick = Math.floor(Math.random() * CANDY_DEFS.length);
      }
      row.push(pick);
    }
    g.push(row);
  }
  return g;
}

function findMatches(g: number[][]): Set<string> {
  const hits = new Set<string>();
  for (let r = 0; r < CANDY_N; r++) {
    for (let c = 0; c < CANDY_N - 2; c++) {
      const v = g[r][c];
      if (v >= 0 && v === g[r][c + 1] && v === g[r][c + 2]) {
        hits.add(`${r},${c}`);
        hits.add(`${r},${c + 1}`);
        hits.add(`${r},${c + 2}`);
      }
    }
  }
  for (let c = 0; c < CANDY_N; c++) {
    for (let r = 0; r < CANDY_N - 2; r++) {
      const v = g[r][c];
      if (v >= 0 && v === g[r + 1][c] && v === g[r + 2][c]) {
        hits.add(`${r},${c}`);
        hits.add(`${r + 1},${c}`);
        hits.add(`${r + 2},${c}`);
      }
    }
  }
  return hits;
}

function resolveCascades(startGrid: number[][]): { grid: number[][]; cleared: number } {
  const g = startGrid.map((r) => [...r]);
  let totalCleared = 0;
  for (let guard = 0; guard < 12; guard++) {
    const matches = findMatches(g);
    if (matches.size === 0) break;
    totalCleared += matches.size;
    matches.forEach((key) => {
      const [r, c] = key.split(',').map(Number);
      g[r][c] = -1;
    });
    for (let c = 0; c < CANDY_N; c++) {
      const col: number[] = [];
      for (let r = CANDY_N - 1; r >= 0; r--) {
        if (g[r][c] !== -1) col.push(g[r][c]);
      }
      while (col.length < CANDY_N) col.push(Math.floor(Math.random() * CANDY_DEFS.length));
      for (let r = CANDY_N - 1, idx = 0; r >= 0; r--, idx++) g[r][c] = col[idx];
    }
  }
  return { grid: g, cleared: totalCleared };
}

export function CandyMatchGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [grid, setGrid] = useState<number[][]>(() => makeCandyGrid());
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [movesLeft, setMovesLeft] = useState(20);
  const [score, setScore] = useState(0);
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);
  const startRef = useRef(Date.now());

  const reset = () => {
    setGrid(makeCandyGrid());
    setSelected(null);
    setMovesLeft(20);
    setScore(0);
    setStarted(false);
    setDone(false);
    startRef.current = Date.now();
  };

  const tapCell = (r: number, c: number) => {
    if (locked || done) return;
    if (!started) {
      setStarted(true);
      startRef.current = Date.now();
      onGameStart();
    }
    if (!selected) {
      setSelected([r, c]);
      return;
    }
    const [sr, sc] = selected;
    if (sr === r && sc === c) {
      setSelected(null);
      return;
    }
    if (Math.abs(sr - r) + Math.abs(sc - c) !== 1) {
      setSelected([r, c]);
      return;
    }

    const swapped = grid.map((row) => [...row]);
    [swapped[sr][sc], swapped[r][c]] = [swapped[r][c], swapped[sr][sc]];
    const { grid: resolved, cleared } = resolveCascades(swapped);
    setSelected(null);
    if (cleared === 0) {
      if (!muted) playTone(200, 0.08, 'sawtooth');
      return;
    }
    const gained = cleared * 25;
    const newScore = score + gained;
    const newMoves = movesLeft - 1;
    setGrid(resolved);
    setScore(newScore);
    setMovesLeft(newMoves);
    if (!muted) playScoreFx(false);

    if (newMoves <= 0) {
      setDone(true);
      if (!muted) playWinFx(false);
      onGameEnd(newScore, Math.max(1, Math.round((Date.now() - startRef.current) / 1000)), true);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[380px] flex items-center justify-between bg-[#fdf2f8] border border-pink-300/60 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-4 text-xs font-bold text-[#831843]">
          <span>Score <strong className="font-mono-num text-lg">{score}</strong></span>
          <span>Moves <strong className="font-mono-num text-lg text-pink-600">{movesLeft}</strong></span>
          <span>Best <strong className="font-mono-num text-base">{Math.max(bestScore, score)}</strong></span>
        </div>
        <button
          type="button"
          onClick={reset}
          className="h-9 px-3 rounded-lg bg-[#db2777] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      <div className="relative w-full max-w-[380px] aspect-square rounded-2xl bg-gradient-to-br from-[#500724] to-[#2e1065] p-2.5 grid grid-cols-6 gap-1.5 shadow-xl">
        {grid.map((row, r) =>
          row.map((val, c) => {
            const def = CANDY_DEFS[val] || CANDY_DEFS[0];
            const Icon = def.icon;
            const isSel = selected?.[0] === r && selected?.[1] === c;
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => tapCell(r, c)}
                className={`rounded-xl flex items-center justify-center text-white shadow-md transition-all cursor-pointer ${def.bg} ${
                  isSel ? 'scale-110 ring-4 ring-white z-10' : 'hover:scale-105'
                }`}
              >
                <Icon className="w-6 h-6 drop-shadow" />
              </button>
            );
          })
        )}
        {done ? (
          <div className="absolute inset-0 rounded-2xl bg-[#3b0764]/88 backdrop-blur-sm flex flex-col items-center justify-center gap-3 text-white p-4 gb-game-fade-in">
            <h3 className="font-display text-2xl font-extrabold text-pink-300">Sweet Run Over!</h3>
            <p className="font-mono-num text-lg">Final Score: {score}</p>
            <button
              type="button"
              onClick={reset}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-500 text-white font-extrabold text-sm cursor-pointer"
            >
              Play Again
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================
// 8. WORD GUESS (5-letter)
// ============================================================
const WORD_LIST = [
  'APPLE', 'BRAIN', 'CHAIR', 'DANCE', 'EARTH', 'FLAME', 'GRAPE', 'HEART',
  'JUICE', 'LIGHT', 'MANGO', 'OCEAN', 'PLANT', 'QUEEN', 'RIVER', 'SMILE',
  'TIGER', 'WATER', 'WORLD', 'GENIE', 'BAZAR', 'POWER', 'DREAM', 'SPARK',
  'SMART', 'CLOUD', 'FRESH', 'GREEN', 'HAPPY', 'MUSIC', 'PEARL', 'ROUND',
  'SHARP', 'STONE', 'SWEET', 'TRAIN', 'VALUE', 'YOUTH', 'ZEBRA', 'CROWN',
];

const KB_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

type LetterState = 'correct' | 'present' | 'absent';

function scoreGuess(guess: string, target: string): LetterState[] {
  const result: LetterState[] = Array(5).fill('absent');
  const pool = target.split('');
  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
      pool[i] = '';
    }
  }
  for (let i = 0; i < 5; i++) {
    if (result[i] === 'correct') continue;
    const found = pool.indexOf(guess[i]);
    if (found >= 0) {
      result[i] = 'present';
      pool[found] = '';
    }
  }
  return result;
}

export function WordGuessGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: SuiteGameProps) {
  const [target, setTarget] = useState(() => WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)]);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState('');
  const [status, setStatus] = useState<'playing' | 'won' | 'over'>('playing');
  const [started, setStarted] = useState(false);
  const startRef = useRef(Date.now());

  const letterHints = useMemo(() => {
    const map: Record<string, LetterState> = {};
    guesses.forEach((g) => {
      const states = scoreGuess(g, target);
      g.split('').forEach((ch, i) => {
        const st = states[i];
        if (st === 'correct') map[ch] = 'correct';
        else if (st === 'present' && map[ch] !== 'correct') map[ch] = 'present';
        else if (!map[ch]) map[ch] = 'absent';
      });
    });
    return map;
  }, [guesses, target]);

  const reset = useCallback(() => {
    setTarget(WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)]);
    setGuesses([]);
    setCurrent('');
    setStatus('playing');
    setStarted(false);
    startRef.current = Date.now();
  }, []);

  const handleKey = useCallback(
    (key: string) => {
      if (locked || status !== 'playing') return;
      if (!started) {
        setStarted(true);
        startRef.current = Date.now();
        onGameStart();
      }
      if (key === 'BACK') {
        setCurrent((c) => c.slice(0, -1));
        return;
      }
      if (key === 'ENTER') {
        if (current.length !== 5) return;
        const nextGuesses = [...guesses, current];
        setGuesses(nextGuesses);
        setCurrent('');
        if (current === target) {
          setStatus('won');
          const pts = (7 - nextGuesses.length) * 150;
          if (!muted) playWinFx(false);
          onGameEnd(pts, Math.max(1, Math.round((Date.now() - startRef.current) / 1000)), true);
        } else if (nextGuesses.length >= 6) {
          setStatus('over');
          if (!muted) playGameOverFx(false);
          onGameEnd(0, Math.max(1, Math.round((Date.now() - startRef.current) / 1000)), false);
        } else if (!muted) {
          playMoveFx(false);
        }
        return;
      }
      if (/^[A-Z]$/.test(key) && current.length < 5) {
        setCurrent((c) => c + key);
      }
    },
    [current, guesses, locked, muted, onGameEnd, onGameStart, started, status, target]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Backspace') handleKey('BACK');
      else if (e.key === 'Enter') handleKey('ENTER');
      else if (/^[a-zA-Z]$/.test(e.key)) handleKey(e.key.toUpperCase());
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKey]);

  const rows = Array.from({ length: 6 }, (_, r) => {
    if (r < guesses.length) return { word: guesses[r], submitted: true };
    if (r === guesses.length && status === 'playing') return { word: current, submitted: false };
    return { word: '', submitted: false };
  });

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[380px] flex items-center justify-between bg-slate-800 border border-slate-600 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-3 text-xs font-bold text-slate-100">
          <Compass className="w-4 h-4 text-emerald-400" />
          <span>Tries {guesses.length}/6</span>
          <span className="text-amber-300">Best {bestScore}</span>
        </div>
        <button
          type="button"
          onClick={reset}
          className="h-8 px-3 rounded-lg bg-slate-600 hover:bg-slate-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> New Word
        </button>
      </div>

      <div className="grid gap-1.5 w-full max-w-[290px]">
        {rows.map((row, r) => {
          const states = row.submitted ? scoreGuess(row.word, target) : [];
          return (
            <div key={r} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }, (_, c) => {
                const ch = row.word[c] || '';
                const st = states[c];
                return (
                  <div
                    key={c}
                    className={`aspect-square rounded-lg border-2 flex items-center justify-center font-display text-xl sm:text-2xl font-extrabold uppercase ${
                      st === 'correct'
                        ? 'bg-[#22c55e] border-[#22c55e] text-white'
                        : st === 'present'
                        ? 'bg-[#eab308] border-[#eab308] text-white'
                        : st === 'absent'
                        ? 'bg-slate-600 border-slate-600 text-white'
                        : ch
                        ? 'bg-slate-100 border-slate-400 text-slate-900'
                        : 'bg-slate-800/70 border-slate-600 text-transparent'
                    }`}
                  >
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {status !== 'playing' ? (
        <div className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm font-bold flex items-center gap-3">
          <Anchor className="w-4 h-4 text-amber-300" />
          <span>{status === 'won' ? `Brilliant! "${target}"` : `Word was "${target}"`}</span>
          <button
            type="button"
            onClick={reset}
            className="px-3 py-1 rounded-lg bg-emerald-500 text-white text-xs font-bold cursor-pointer"
          >
            Next
          </button>
        </div>
      ) : null}

      <div className="w-full max-w-[440px] space-y-1.5">
        {KB_ROWS.map((row, ri) => (
          <div key={ri} className="flex justify-center gap-1">
            {row.map((k) => {
              const st = letterHints[k];
              const wide = k === 'ENTER' || k === 'BACK';
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleKey(k)}
                  className={`h-10 sm:h-11 rounded-lg font-bold text-[11px] sm:text-xs transition-colors cursor-pointer touch-manipulation ${
                    wide ? 'px-2.5 sm:px-3.5' : 'w-7 sm:w-9'
                  } ${
                    st === 'correct'
                      ? 'bg-[#22c55e] text-white'
                      : st === 'present'
                      ? 'bg-[#eab308] text-white'
                      : st === 'absent'
                      ? 'bg-slate-600 text-white'
                      : 'bg-slate-200 text-slate-900 hover:bg-white'
                  }`}
                >
                  {k === 'BACK' ? '⌫' : k}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
