import { CheckCircle2, Lightbulb, RotateCcw, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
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

interface Coord {
  r: number;
  c: number;
}

interface PlacedWord {
  word: string;
  cells: Coord[];
  color: string;
}

const THEMES: Array<{ title: string; words: string[] }> = [
  {
    title: 'Shopping & Tech',
    words: ['GENIE', 'BAZAR', 'CART', 'WATCH', 'PHONE', 'ORDER', 'GIFT', 'DEAL'],
  },
  {
    title: 'Fresh Fruits',
    words: ['MANGO', 'APPLE', 'GRAPE', 'BERRY', 'LEMON', 'MELON', 'PEACH', 'PLUM'],
  },
  {
    title: 'Nature & Sky',
    words: ['RIVER', 'CLOUD', 'GREEN', 'OCEAN', 'SUNNY', 'TIGER', 'LOTUS', 'FOREST'],
  },
  {
    title: 'Arcade Rush',
    words: ['SNAKE', 'PILOT', 'SCORE', 'LEVEL', 'QUEST', 'LUDO', 'DINO', 'BOOST'],
  },
];

const HIGHLIGHT_COLORS = [
  'bg-sky-500 text-white',
  'bg-amber-400 text-slate-950',
  'bg-indigo-500 text-white',
  'bg-rose-500 text-white',
  'bg-violet-500 text-white',
  'bg-teal-500 text-white',
  'bg-orange-500 text-white',
  'bg-cyan-500 text-slate-950',
];

const GRID_SIZE = 10;
const DIRS: Array<[number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
  [0, -1],
  [-1, 0],
];

function buildWordPuzzle(themeIdx: number): {
  title: string;
  grid: string[][];
  placed: PlacedWord[];
} {
  const theme = THEMES[themeIdx % THEMES.length];
  const grid: string[][] = Array.from({ length: GRID_SIZE }, () =>
    Array(GRID_SIZE).fill('')
  );
  const placed: PlacedWord[] = [];

  for (let wIdx = 0; wIdx < theme.words.length; wIdx++) {
    const word = theme.words[wIdx];
    let ok = false;
    for (let attempt = 0; attempt < 180 && !ok; attempt++) {
      const [dr, dc] = DIRS[Math.floor(Math.random() * DIRS.length)];
      const r0 = Math.floor(Math.random() * GRID_SIZE);
      const c0 = Math.floor(Math.random() * GRID_SIZE);
      const rEnd = r0 + dr * (word.length - 1);
      const cEnd = c0 + dc * (word.length - 1);
      if (rEnd < 0 || rEnd >= GRID_SIZE || cEnd < 0 || cEnd >= GRID_SIZE) continue;

      let fits = true;
      const cells: Coord[] = [];
      for (let i = 0; i < word.length; i++) {
        const rr = r0 + dr * i;
        const cc = c0 + dc * i;
        if (grid[rr][cc] !== '' && grid[rr][cc] !== word[i]) {
          fits = false;
          break;
        }
        cells.push({ r: rr, c: cc });
      }
      if (fits) {
        cells.forEach((cell, i) => {
          grid[cell.r][cell.c] = word[i];
        });
        placed.push({
          word,
          cells,
          color: HIGHLIGHT_COLORS[placed.length % HIGHLIGHT_COLORS.length],
        });
        ok = true;
      }
    }
  }

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!grid[r][c]) {
        grid[r][c] = letters[Math.floor(Math.random() * letters.length)];
      }
    }
  }

  return { title: theme.title, grid, placed };
}

function getLineCells(start: Coord, end: Coord): Coord[] {
  const dr = end.r - start.r;
  const dc = end.c - start.c;
  const absR = Math.abs(dr);
  const absC = Math.abs(dc);
  if (dr !== 0 && dc !== 0 && absR !== absC) return [];
  const steps = Math.max(absR, absC);
  const sr = dr === 0 ? 0 : dr / absR;
  const sc = dc === 0 ? 0 : dc / absC;
  const cells: Coord[] = [];
  for (let i = 0; i <= steps; i++) {
    cells.push({ r: start.r + sr * i, c: start.c + sc * i });
  }
  return cells;
}

export function WordSearchGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [themeIdx, setThemeIdx] = useState(0);
  const [puzzle, setPuzzle] = useState(() => buildWordPuzzle(0));
  const [foundWords, setFoundWords] = useState<string[]>([]);
  const [dragStart, setDragStart] = useState<Coord | null>(null);
  const [dragCells, setDragCells] = useState<Coord[]>([]);
  const [hintCell, setHintCell] = useState<Coord | null>(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(120);

  const startedAtRef = useRef(Date.now());
  const reportedRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const scoreRef = useRef(0);
  scoreRef.current = score;

  const finishRound = useCallback(
    (finalScore: number, completed: boolean) => {
      if (reportedRef.current) return;
      reportedRef.current = true;
      setStatus('over');
      const dur = Math.max(4, Math.round((Date.now() - startedAtRef.current) / 1000));
      if (completed) playWinFx(mutedRef.current);
      onGameEnd(finalScore, dur, completed);
    },
    [onGameEnd]
  );

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    setThemeIdx(0);
    setPuzzle(buildWordPuzzle(0));
    setFoundWords([]);
    setDragStart(null);
    setDragCells([]);
    setHintCell(null);
    setScore(0);
    scoreRef.current = 0;
    setTimeLeft(120);
    setStatus('playing');
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    onGameStart();
  }, [onGameStart]);

  useEffect(() => {
    if (locked && status === 'playing') setStatus('over');
  }, [locked, status]);

  useEffect(() => {
    if (status !== 'playing') return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          finishRound(scoreRef.current, false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [finishRound, status]);

  const commitDragSelection = useCallback(() => {
    if (!dragStart || dragCells.length < 2) {
      setDragStart(null);
      setDragCells([]);
      return;
    }

    const forward = dragCells.map((c) => puzzle.grid[c.r][c.c]).join('');
    const backward = forward.split('').reverse().join('');

    const matched = puzzle.placed.find(
      (pw) =>
        !foundWords.includes(pw.word) &&
        (pw.word === forward || pw.word === backward)
    );

    if (matched) {
      const nextFound = [...foundWords, matched.word];
      const nextScore = score + matched.word.length * 25;
      setFoundWords(nextFound);
      setScore(nextScore);
      setHintCell(null);
      playScoreFx(mutedRef.current);

      if (nextFound.length >= puzzle.placed.length) {
        const bonus = nextScore + 200;
        setScore(bonus);
        playWinFx(mutedRef.current);
        const nextTheme = themeIdx + 1;
        window.setTimeout(() => {
          setThemeIdx(nextTheme);
          setPuzzle(buildWordPuzzle(nextTheme));
          setFoundWords([]);
          setTimeLeft((t) => Math.min(150, t + 45));
        }, 550);
      }
    }

    setDragStart(null);
    setDragCells([]);
  }, [dragCells, dragStart, foundWords, puzzle, score, themeIdx]);

  useEffect(() => {
    const onUp = () => {
      if (dragStart) commitDragSelection();
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, [commitDragSelection, dragStart]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart || status !== 'playing') return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const rAttr = el?.getAttribute('data-r');
    const cAttr = el?.getAttribute('data-c');
    if (rAttr !== null && cAttr !== null && rAttr !== undefined && cAttr !== undefined) {
      const line = getLineCells(dragStart, { r: Number(rAttr), c: Number(cAttr) });
      if (line.length > 0) setDragCells(line);
    }
  };

  const handleHint = () => {
    if (status !== 'playing') return;
    const target = puzzle.placed.find((pw) => !foundWords.includes(pw.word));
    if (target) {
      setHintCell(target.cells[0]);
      playMoveFx(mutedRef.current);
    }
  };

  const cellHighlight = new Map<string, string>();
  for (const pw of puzzle.placed) {
    if (foundWords.includes(pw.word)) {
      pw.cells.forEach((c) => cellHighlight.set(`${c.r},${c.c}`, pw.color));
    }
  }
  const dragSet = new Set(dragCells.map((c) => `${c.r},${c.c}`));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-800/85 border border-slate-600/40 rounded-xl px-4 py-3 text-slate-100">
        <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold">
          <span>
            Theme: <strong className="text-sky-300">{puzzle.title}</strong>
          </span>
          <span>
            Score: <strong className="font-mono-num text-amber-300">{score}</strong>
          </span>
          <span>
            Time: <strong className="font-mono-num text-sky-200">{timeLeft}s</strong>
          </span>
          <span className="hidden sm:inline text-slate-300">
            Best: <strong className="font-mono-num text-amber-300">{Math.max(bestScore, score)}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleHint}
            disabled={status !== 'playing'}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 disabled:opacity-45 cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Hint</span>
          </button>
          <button
            type="button"
            onClick={startGame}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold hover:bg-sky-400 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Grid</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,480px)_1fr] gap-5 items-start">
        <div
          onPointerMove={handlePointerMove}
          className="relative select-none touch-none rounded-2xl border-2 border-slate-400/35 bg-[#F8FAFC] p-3 sm:p-4 shadow-lg"
        >
          <div className="grid grid-cols-10 gap-1 aspect-square">
            {puzzle.grid.map((row, r) =>
              row.map((letter, c) => {
                const key = `${r},${c}`;
                const foundColor = cellHighlight.get(key);
                const isDragging = dragSet.has(key);
                const isHint = hintCell?.r === r && hintCell?.c === c;
                return (
                  <button
                    key={key}
                    type="button"
                    data-r={r}
                    data-c={c}
                    onPointerDown={() => {
                      if (status !== 'playing') return;
                      setDragStart({ r, c });
                      setDragCells([{ r, c }]);
                    }}
                    className={`rounded-lg font-display font-bold text-sm sm:text-base flex items-center justify-center transition-colors cursor-pointer ${
                      isDragging
                        ? 'bg-amber-400 text-slate-950 scale-105'
                        : foundColor
                        ? foundColor
                        : isHint
                        ? 'bg-amber-100 ring-2 ring-amber-400 text-slate-900 animate-pulse'
                        : 'bg-slate-200/75 text-slate-800 hover:bg-sky-100'
                    }`}
                  >
                    {letter}
                  </button>
                );
              })
            )}
          </div>

          {status !== 'playing' ? (
            <div className="absolute inset-0 rounded-2xl bg-[#1A2736]/84 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white gb-game-fade-in">
              <Search className="w-12 h-12 text-amber-400 mb-3" />
              <h3 className="font-display text-2xl font-bold text-sky-200">
                {status === 'over' ? "Time's Up!" : 'Word Search Quest'}
              </h3>
              <p className="text-sm text-slate-200 mt-1 max-w-xs">
                {status === 'over'
                  ? `Final Score: ${score} pts · Words Found: ${foundWords.length}`
                  : 'Drag across horizontal, vertical, or diagonal letters to circle hidden words!'}
              </p>
              <button
                type="button"
                onClick={startGame}
                className="mt-5 px-6 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm hover:bg-amber-300 cursor-pointer"
              >
                {status === 'over' ? 'Play Again' : 'Start Word Hunt'}
              </button>
            </div>
          ) : null}
        </div>

        {/* Word Bank */}
        <div className="bg-slate-800/85 border border-slate-600/40 rounded-2xl p-5 space-y-4 text-slate-100">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-white">
              Words to Find ({foundWords.length}/{puzzle.placed.length})
            </h3>
            <span className="text-xs font-semibold text-amber-300">
              Pack #{themeIdx + 1}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {puzzle.placed.map((pw) => {
              const found = foundWords.includes(pw.word);
              return (
                <div
                  key={pw.word}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-bold ${
                    found
                      ? 'bg-sky-500 text-slate-950 border-sky-400 line-through'
                      : 'bg-slate-900/75 text-slate-100 border-slate-600/50'
                  }`}
                >
                  <span>{pw.word}</span>
                  {found ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
