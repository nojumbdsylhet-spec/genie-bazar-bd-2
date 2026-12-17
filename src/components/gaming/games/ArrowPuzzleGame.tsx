import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Heart,
  Lightbulb,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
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

type Dir = 'up' | 'down' | 'left' | 'right';

interface ArrowTile {
  id: string;
  r: number;
  c: number;
  dir: Dir;
  color: string;
}

const PALETTE = [
  '#008A2E',
  '#F59E0B',
  '#0284C7',
  '#E11D48',
  '#7C3AED',
  '#EA580C',
];

const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

function stepDelta(dir: Dir): [number, number] {
  if (dir === 'up') return [-1, 0];
  if (dir === 'down') return [1, 0];
  if (dir === 'left') return [0, -1];
  return [0, 1];
}

function isRayClear(
  r: number,
  c: number,
  dir: Dir,
  size: number,
  occupied: Set<string>
): boolean {
  const [dr, dc] = stepDelta(dir);
  let nr = r + dr;
  let nc = c + dc;
  while (nr >= 0 && nr < size && nc >= 0 && nc < size) {
    if (occupied.has(`${nr},${nc}`)) return false;
    nr += dr;
    nc += dc;
  }
  return true;
}

// Guaranteed solvable reverse construction: each placed arrow has a clear ray past all previously placed arrows.
function generateSolvableLevel(levelNum: number): { size: number; tiles: ArrowTile[] } {
  const size = levelNum <= 2 ? 5 : levelNum <= 5 ? 6 : 7;
  const targetCount = Math.min(size * size - 2, 12 + levelNum * 3);

  const tiles: ArrowTile[] = [];
  const occupied = new Set<string>();

  const candidates: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      candidates.push({ r, c });
    }
  }

  for (let step = 0; step < targetCount * 3 && tiles.length < targetCount; step++) {
    // Shuffle cell sampling
    const shuffledCells = [...candidates].sort(() => Math.random() - 0.5);
    let placed = false;

    for (const cell of shuffledCells) {
      const key = `${cell.r},${cell.c}`;
      if (occupied.has(key)) continue;

      const shuffledDirs = [...DIRS].sort(() => Math.random() - 0.5);
      for (const dir of shuffledDirs) {
        if (isRayClear(cell.r, cell.c, dir, size, occupied)) {
          occupied.add(key);
          tiles.push({
            id: `${levelNum}-${cell.r}-${cell.c}`,
            r: cell.r,
            c: cell.c,
            dir,
            color: PALETTE[(cell.r + cell.c + tiles.length) % PALETTE.length],
          });
          placed = true;
          break;
        }
      }
      if (placed) break;
    }
    if (!placed) break;
  }

  return { size, tiles };
}

function DirIcon({ dir }: { dir: Dir }) {
  if (dir === 'up') return <ArrowUp className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.6]" />;
  if (dir === 'down') return <ArrowDown className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.6]" />;
  if (dir === 'left') return <ArrowLeft className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.6]" />;
  return <ArrowRight className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.6]" />;
}

export function ArrowPuzzleGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [level, setLevel] = useState(1);
  const [gridSize, setGridSize] = useState(5);
  const [tiles, setTiles] = useState<ArrowTile[]>(() => generateSolvableLevel(1).tiles);
  const [hearts, setHearts] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [shakeId, setShakeId] = useState<string | null>(null);
  const [hintId, setHintId] = useState<string | null>(null);

  const startedAtRef = useRef<number>(Date.now());
  const reportedRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const loadLevel = useCallback((lvl: number) => {
    const gen = generateSolvableLevel(lvl);
    setLevel(lvl);
    setGridSize(gen.size);
    setTiles(gen.tiles);
    setHintId(null);
    setShakeId(null);
  }, []);

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    setHearts(3);
    setScore(0);
    setCombo(0);
    loadLevel(1);
    setStatus('playing');
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    onGameStart();
  }, [loadLevel, onGameStart]);

  useEffect(() => {
    if (locked && status === 'playing') {
      setStatus('over');
    }
  }, [locked, status]);

  const finishGame = useCallback(
    (finalScore: number, completed: boolean) => {
      if (reportedRef.current) return;
      reportedRef.current = true;
      setStatus('over');
      const dur = Math.max(3, Math.round((Date.now() - startedAtRef.current) / 1000));
      if (completed) playWinFx(mutedRef.current);
      else playGameOverFx(mutedRef.current);
      onGameEnd(finalScore, dur, completed);
    },
    [onGameEnd]
  );

  const handleTapTile = (tile: ArrowTile) => {
    if (status !== 'playing' || lockedRef.current) return;
    const occupied = new Set(tiles.map((t) => `${t.r},${t.c}`));
    const clear = isRayClear(tile.r, tile.c, tile.dir, gridSize, occupied);

    if (clear) {
      const nextCombo = combo + 1;
      const pts = 20 + Math.min(40, nextCombo * 4);
      const nextScore = score + pts;
      const remaining = tiles.filter((t) => t.id !== tile.id);

      setHintId(null);
      setCombo(nextCombo);
      setScore(nextScore);
      setTiles(remaining);
      playScoreFx(mutedRef.current);

      if (remaining.length === 0) {
        const bonusScore = nextScore + level * 100;
        setScore(bonusScore);
        playWinFx(mutedRef.current);
        window.setTimeout(() => {
          loadLevel(level + 1);
        }, 420);
      }
    } else {
      playMoveFx(mutedRef.current);
      setCombo(0);
      setShakeId(tile.id);
      window.setTimeout(() => setShakeId(null), 350);

      const nextHearts = hearts - 1;
      setHearts(nextHearts);
      if (nextHearts <= 0) {
        finishGame(score, false);
      }
    }
  };

  const handleHint = () => {
    if (status !== 'playing') return;
    const occupied = new Set(tiles.map((t) => `${t.r},${t.c}`));
    const clearTile = tiles.find((t) =>
      isRayClear(t.r, t.c, t.dir, gridSize, occupied)
    );
    if (clearTile) {
      setHintId(clearTile.id);
      playMoveFx(mutedRef.current);
    }
  };

  const tileMap = new Map(tiles.map((t) => [`${t.r},${t.c}`, t]));

  return (
    <div className="space-y-4">
      {/* Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#EAF7E8]/60 border border-[#003B24]/12 rounded-xl px-4 py-3">
        <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold text-[#003B24]">
          <span>
            Level: <strong className="font-mono-num text-[#008A2E]">{level}</strong>
          </span>
          <span>
            Score: <strong className="font-mono-num text-[#008A2E]">{score}</strong>
          </span>
          <span>
            Left: <strong className="font-mono-num">{tiles.length}</strong>
          </span>
          <span className="hidden sm:inline">
            Best: <strong className="font-mono-num">{Math.max(bestScore, score)}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 mr-2" aria-label={`${hearts} lives remaining`}>
            {[0, 1, 2].map((i) => (
              <Heart
                key={i}
                className={`w-4 h-4 ${
                  i < hearts ? 'fill-rose-500 text-rose-500' : 'text-[#003B24]/20'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={handleHint}
            disabled={status !== 'playing'}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-[#ffe066] disabled:opacity-45 cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Hint</span>
          </button>
          <button
            type="button"
            onClick={startGame}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#003B24]/20 bg-white text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
        </div>
      </div>

      {/* Puzzle Grid Stage */}
      <div className="relative max-w-[520px] mx-auto rounded-2xl border-2 border-[#003B24]/15 bg-gradient-to-br from-[#F8FCF7] to-[#EAF7E8] p-3 sm:p-5 shadow-sm">
        <div
          className="grid gap-1.5 sm:gap-2 aspect-square"
          style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: gridSize * gridSize }).map((_, idx) => {
            const r = Math.floor(idx / gridSize);
            const c = idx % gridSize;
            const tile = tileMap.get(`${r},${c}`);

            if (!tile) {
              return (
                <div
                  key={`${r}-${c}`}
                  className="rounded-xl bg-[#003B24]/5 border border-dashed border-[#003B24]/10"
                />
              );
            }

            const isShaking = shakeId === tile.id;
            const isHint = hintId === tile.id;

            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => handleTapTile(tile)}
                className={`rounded-xl text-white flex items-center justify-center shadow-sm transition-transform active:scale-90 hover:brightness-110 cursor-pointer ${
                  isShaking ? 'ring-4 ring-rose-500 scale-95' : ''
                } ${isHint ? 'ring-4 ring-[#FFD43B] animate-pulse' : ''}`}
                style={{ backgroundColor: tile.color }}
                aria-label={`Arrow pointing ${tile.dir}`}
              >
                <DirIcon dir={tile.dir} />
              </button>
            );
          })}
        </div>

        {status !== 'playing' ? (
          <div className="absolute inset-0 rounded-2xl bg-[#003B24]/84 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center text-white">
            <Sparkles className="w-12 h-12 text-[#FFD43B] mb-3" />
            <h3 className="font-display text-2xl font-bold">
              {status === 'over' ? 'Out of Hearts!' : 'Arrow Escape Puzzle'}
            </h3>
            <p className="text-sm text-white/85 mt-1 max-w-xs">
              {status === 'over'
                ? `Reached Level ${level} · Final Score: ${score} pts`
                : 'Tap any arrow whose straight path to the board edge is completely clear!'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-5 px-6 py-2.5 rounded-xl bg-[#FFD43B] text-[#003B24] font-bold text-sm hover:bg-white cursor-pointer"
            >
              {status === 'over' ? 'Play Again' : 'Start Puzzle'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
