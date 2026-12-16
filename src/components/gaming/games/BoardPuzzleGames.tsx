import {
  Anchor,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Compass,
  Flame,
  Gem,
  Leaf,
  RotateCcw,
  Sun,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playGameOverFx, playMoveFx, playScoreFx, playWinFx } from '../../../lib/gameAudio.ts';
import type { GameInstanceProps, GamePhase } from './CanvasArcadeGames.tsx';

// 5. 2048 SLIDE
type Grid2048 = number[][];

function createEmptyGrid(): Grid2048 {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(grid: Grid2048): Grid2048 {
  const empty: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (grid[r][c] === 0) empty.push({ r, c });
    }
  }
  if (empty.length === 0) return grid;
  const pick = empty[Math.floor(Math.random() * empty.length)];
  const copy = grid.map((row) => [...row]);
  copy[pick.r][pick.c] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function slideRowLeft(row: number[]): { row: number[]; gained: number; moved: boolean } {
  const nonZero = row.filter((n) => n !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i += 1) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i += 1;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  const moved = merged.some((v, idx) => v !== row[idx]);
  return { row: merged, gained, moved };
}

function canMove2048(grid: Grid2048): boolean {
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (grid[r][c] === 0) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

export function Game2048({
  muted,
  bestScore,
  onGameStart,
  onGameEnd,
}: GameInstanceProps) {
  const [grid, setGrid] = useState<Grid2048>(() => addRandomTile(addRandomTile(createEmptyGrid())));
  const [score, setScore] = useState(0);
  const [phase, setPhase] = useState<GamePhase>('PLAYING');
  const startTimeRef = useRef<number>(Date.now());
  const loggedStartRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const ensureStartTracked = useCallback(() => {
    if (!loggedStartRef.current) {
      loggedStartRef.current = true;
      startTimeRef.current = Date.now();
      onGameStart();
    }
  }, [onGameStart]);

  const restart = useCallback(() => {
    setGrid(addRandomTile(addRandomTile(createEmptyGrid())));
    setScore(0);
    setPhase('PLAYING');
    loggedStartRef.current = true;
    startTimeRef.current = Date.now();
    onGameStart();
  }, [onGameStart]);

  const move = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      if (phase !== 'PLAYING') return;
      ensureStartTracked();

      setGrid((prev) => {
        let working = prev.map((r) => [...r]);
        let totalGained = 0;
        let anyMoved = false;

        const rotateClockwise = (g: Grid2048) =>
          g[0].map((_, c) => g.map((row) => row[c]).reverse());

        const rotations = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
        for (let i = 0; i < rotations; i += 1) working = rotateClockwise(working);

        working = working.map((r) => {
          const res = slideRowLeft(r);
          if (res.moved) anyMoved = true;
          totalGained += res.gained;
          return res.row;
        });

        for (let i = 0; i < (4 - rotations) % 4; i += 1) {
          working = rotateClockwise(working);
        }

        if (!anyMoved) return prev;

        const nextGrid = addRandomTile(working);
        if (totalGained > 0) {
          playScoreFx(muted);
          setScore((s) => s + totalGained);
        } else {
          playMoveFx(muted);
        }

        if (!canMove2048(nextGrid)) {
          setPhase('GAME_OVER');
          playGameOverFx(muted);
          const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          onGameEnd(score + totalGained, dur, true);
        }
        return nextGrid;
      });
    },
    [ensureStartTracked, muted, onGameEnd, phase, score]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== 'PLAYING') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowLeft' || e.key === 'a') move('left');
      if (e.key === 'ArrowRight' || e.key === 'd') move('right');
      if (e.key === 'ArrowUp' || e.key === 'w') move('up');
      if (e.key === 'ArrowDown' || e.key === 's') move('down');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, phase]);

  const tileStyle = (val: number) => {
    if (val === 0) return 'bg-[#003B24]/10 text-transparent';
    if (val === 2) return 'bg-white text-[#003B24] border border-[#003B24]/15';
    if (val === 4) return 'bg-[#EAF7E8] text-[#003B24] border border-[#008A2E]/25';
    if (val === 8) return 'bg-[#FFD43B]/60 text-[#003B24]';
    if (val === 16) return 'bg-[#FFD43B] text-[#003B24]';
    if (val <= 64) return 'bg-[#008A2E] text-white';
    return 'bg-[#003B24] text-[#FFD43B]';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#EAF7E8] border border-[#003B24]/12">
        <div className="flex items-center gap-5 text-sm">
          <div>
            <span className="text-xs text-[#003B24]/65 block">Score</span>
            <span className="font-mono-num font-bold text-lg text-[#003B24]">{score}</span>
          </div>
          <div>
            <span className="text-xs text-[#003B24]/65 block">Best</span>
            <span className="font-mono-num font-bold text-lg text-[#008A2E]">
              {Math.max(bestScore, score)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={restart}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New Board</span>
        </button>
      </div>

      <div
        className="relative mx-auto w-full max-w-[360px] aspect-square p-3 rounded-xl bg-[#003B24]/12 border border-[#003B24]/15 select-none touch-none"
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
          if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
          if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
          else move(dy > 0 ? 'down' : 'up');
        }}
      >
        <div className="grid grid-cols-4 gap-2.5 h-full">
          {grid.flatMap((row, r) =>
            row.map((val, c) => (
              <div
                key={`${r}-${c}`}
                className={`rounded-lg flex items-center justify-center font-mono-num font-bold text-xl sm:text-2xl transition-colors ${tileStyle(
                  val
                )}`}
              >
                {val > 0 ? val : ''}
              </div>
            ))
          )}
        </div>

        {phase === 'GAME_OVER' ? (
          <div className="absolute inset-0 bg-[#003B24]/85 rounded-xl flex flex-col items-center justify-center p-6 text-center text-white">
            <h3 className="font-display text-2xl font-bold mb-2">No Moves Left</h3>
            <p className="text-xs text-white/80 mb-4">Final Score: {score}</p>
            <button
              type="button"
              onClick={restart}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm cursor-pointer"
            >
              Play Again
            </button>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col items-center gap-1.5 select-none">
        <button
          type="button"
          onClick={() => move('up')}
          aria-label="Slide Up"
          className="w-13 h-11 rounded-lg bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center text-[#003B24] active:bg-[#008A2E] active:text-white cursor-pointer touch-manipulation"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => move('left')}
            aria-label="Slide Left"
            className="w-13 h-11 rounded-lg bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center text-[#003B24] active:bg-[#008A2E] active:text-white cursor-pointer touch-manipulation"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => move('down')}
            aria-label="Slide Down"
            className="w-13 h-11 rounded-lg bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center text-[#003B24] active:bg-[#008A2E] active:text-white cursor-pointer touch-manipulation"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => move('right')}
            aria-label="Slide Right"
            className="w-13 h-11 rounded-lg bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center text-[#003B24] active:bg-[#008A2E] active:text-white cursor-pointer touch-manipulation"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// 6. MEMORY MATCH
const MEMORY_ICONS = [
  { key: 'leaf', label: 'Leaf', Icon: Leaf },
  { key: 'gem', label: 'Gem', Icon: Gem },
  { key: 'zap', label: 'Bolt', Icon: Zap },
  { key: 'sun', label: 'Sun', Icon: Sun },
  { key: 'compass', label: 'Compass', Icon: Compass },
  { key: 'award', label: 'Award', Icon: Award },
  { key: 'flame', label: 'Flame', Icon: Flame },
  { key: 'anchor', label: 'Anchor', Icon: Anchor },
];

interface MemoryCard {
  uid: number;
  pairKey: string;
  matched: boolean;
}

function buildShuffledDeck(): MemoryCard[] {
  const doubled = [...MEMORY_ICONS, ...MEMORY_ICONS].map((item, idx) => ({
    uid: idx,
    pairKey: item.key,
    matched: false,
  }));
  for (let i = doubled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled;
}

export function MemoryMatchGame({
  muted,
  bestScore,
  onGameStart,
  onGameEnd,
}: GameInstanceProps) {
  const [cards, setCards] = useState<MemoryCard[]>(() => buildShuffledDeck());
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);
  const [score, setScore] = useState(0);
  const lockedRef = useRef(false);
  const startedRef = useRef(false);
  const startTimeRef = useRef<number>(Date.now());
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const restart = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    lockedRef.current = false;
    setCards(buildShuffledDeck());
    setFlipped([]);
    setMoves(0);
    setWon(false);
    setScore(0);
    startedRef.current = true;
    startTimeRef.current = Date.now();
    onGameStart();
  };

  const handleCardClick = (uid: number) => {
    if (lockedRef.current || won) return;
    const card = cards.find((c) => c.uid === uid);
    if (!card || card.matched || flipped.includes(uid)) return;

    if (!startedRef.current) {
      startedRef.current = true;
      startTimeRef.current = Date.now();
      onGameStart();
    }

    playMoveFx(muted);
    const nextFlipped = [...flipped, uid];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [firstId, secondId] = nextFlipped;
      const first = cards.find((c) => c.uid === firstId)!;
      const second = cards.find((c) => c.uid === secondId)!;

      if (first.pairKey === second.pairKey) {
        playScoreFx(muted);
        const updated = cards.map((c) =>
          c.uid === firstId || c.uid === secondId ? { ...c, matched: true } : c
        );
        setCards(updated);
        setFlipped([]);

        if (updated.every((c) => c.matched)) {
          const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          const finalScore = Math.max(100, 1200 - nextMoves * 35 - dur * 2);
          setScore(finalScore);
          setWon(true);
          playWinFx(muted);
          onGameEnd(finalScore, dur, true);
        }
      } else {
        lockedRef.current = true;
        timerRef.current = window.setTimeout(() => {
          setFlipped([]);
          lockedRef.current = false;
        }, 650);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#EAF7E8] border border-[#003B24]/12">
        <div className="flex items-center gap-5 text-sm">
          <div>
            <span className="text-xs text-[#003B24]/65 block">Moves</span>
            <span className="font-mono-num font-bold text-lg text-[#003B24]">{moves}</span>
          </div>
          <div>
            <span className="text-xs text-[#003B24]/65 block">Pairs</span>
            <span className="font-mono-num font-bold text-lg text-[#003B24]">
              {cards.filter((c) => c.matched).length / 2}/8
            </span>
          </div>
          <div>
            <span className="text-xs text-[#003B24]/65 block">Best Score</span>
            <span className="font-mono-num font-bold text-lg text-[#008A2E]">
              {Math.max(bestScore, score)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={restart}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Shuffle Deck</span>
        </button>
      </div>

      <div className="relative mx-auto w-full max-w-[380px] grid grid-cols-4 gap-2.5">
        {cards.map((card) => {
          const isRevealed = card.matched || flipped.includes(card.uid);
          const meta = MEMORY_ICONS.find((m) => m.key === card.pairKey)!;
          const Icon = meta.Icon;
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleCardClick(card.uid)}
              aria-label={isRevealed ? meta.label : 'Hidden memory card'}
              className={`aspect-square rounded-xl border flex items-center justify-center transition-all cursor-pointer touch-manipulation ${
                card.matched
                  ? 'bg-[#EAF7E8] border-[#008A2E] text-[#008A2E]'
                  : isRevealed
                  ? 'bg-[#FFD43B] border-[#003B24]/25 text-[#003B24]'
                  : 'bg-[#003B24] border-[#003B24] text-white/40 hover:bg-[#008A2E]'
              }`}
            >
              {isRevealed ? (
                <Icon className="w-7 h-7" aria-hidden="true" />
              ) : (
                <span className="font-display font-bold text-lg">G</span>
              )}
            </button>
          );
        })}

        {won ? (
          <div className="absolute inset-0 bg-[#003B24]/88 rounded-xl flex flex-col items-center justify-center p-6 text-center text-white">
            <h3 className="font-display text-2xl font-bold mb-1">Board Cleared!</h3>
            <p className="text-xs text-white/80 mb-4">
              Completed in {moves} moves · Score: {score}
            </p>
            <button
              type="button"
              onClick={restart}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm cursor-pointer"
            >
              Play Again
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// 7. TIC-TAC-TOE AI
const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Array<'X' | 'O' | null>): {
  winner: 'X' | 'O' | 'Draw' | null;
  line: number[];
} {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'Draw', line: [] };
  }
  return { winner: null, line: [] };
}

function chooseBotMove(board: Array<'X' | 'O' | null>): number {
  const open = board
    .map((v, i) => (v === null ? i : -1))
    .filter((i) => i !== -1);
  if (open.length === 0) return -1;

  // Win if possible
  for (const idx of open) {
    const copy = [...board];
    copy[idx] = 'O';
    if (checkWinner(copy).winner === 'O') return idx;
  }
  // Block player win
  for (const idx of open) {
    const copy = [...board];
    copy[idx] = 'X';
    if (checkWinner(copy).winner === 'X') return idx;
  }
  if (board[4] === null && Math.random() > 0.2) return 4;
  return open[Math.floor(Math.random() * open.length)];
}

export function TicTacToeGame({
  muted,
  bestScore,
  onGameStart,
  onGameEnd,
}: GameInstanceProps) {
  const [board, setBoard] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [mode, setMode] = useState<'ai' | 'pvp'>('ai');
  const [score, setScore] = useState(0);
  const [botThinking, setBotThinking] = useState(false);
  const startedRef = useRef(false);
  const startTimeRef = useRef<number>(Date.now());
  const botTimerRef = useRef<number | null>(null);

  const result = checkWinner(board);

  useEffect(() => {
    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    };
  }, []);

  const resetBoard = (nextMode = mode) => {
    if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    setBoard(Array(9).fill(null));
    setTurn('X');
    setBotThinking(false);
    setMode(nextMode);
    startedRef.current = true;
    startTimeRef.current = Date.now();
    onGameStart();
  };

  const finishRound = useCallback(
    (winner: 'X' | 'O' | 'Draw', currentScore: number) => {
      const gained = winner === 'X' ? 100 : winner === 'Draw' ? 30 : 0;
      const nextScore = currentScore + gained;
      if (winner === 'X') {
        setScore(nextScore);
        playWinFx(muted);
      } else if (winner === 'Draw') {
        setScore(nextScore);
        playScoreFx(muted);
      } else {
        playGameOverFx(muted);
      }
      const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      onGameEnd(nextScore, dur, true);
    },
    [muted, onGameEnd]
  );

  const handleCellClick = (idx: number) => {
    if (board[idx] || result.winner || botThinking) return;
    if (!startedRef.current) {
      startedRef.current = true;
      startTimeRef.current = Date.now();
      onGameStart();
    }

    playMoveFx(muted);
    const nextBoard = [...board];
    nextBoard[idx] = turn;
    setBoard(nextBoard);

    const check = checkWinner(nextBoard);
    if (check.winner) {
      finishRound(check.winner, score);
      return;
    }

    if (mode === 'ai' && turn === 'X') {
      setTurn('O');
      setBotThinking(true);
      botTimerRef.current = window.setTimeout(() => {
        const moveIdx = chooseBotMove(nextBoard);
        if (moveIdx !== -1) {
          const aiBoard = [...nextBoard];
          aiBoard[moveIdx] = 'O';
          setBoard(aiBoard);
          playMoveFx(muted);
          const aiCheck = checkWinner(aiBoard);
          if (aiCheck.winner) {
            finishRound(aiCheck.winner, score);
          } else {
            setTurn('X');
          }
        }
        setBotThinking(false);
      }, 420);
    } else {
      setTurn(turn === 'X' ? 'O' : 'X');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#EAF7E8] border border-[#003B24]/12">
        <div className="flex items-center gap-5 text-sm">
          <div>
            <span className="text-xs text-[#003B24]/65 block">Session Score</span>
            <span className="font-mono-num font-bold text-lg text-[#003B24]">{score}</span>
          </div>
          <div>
            <span className="text-xs text-[#003B24]/65 block">Best</span>
            <span className="font-mono-num font-bold text-lg text-[#008A2E]">
              {Math.max(bestScore, score)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-white border border-[#003B24]/15 p-0.5">
            <button
              type="button"
              onClick={() => resetBoard('ai')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'ai' ? 'bg-[#008A2E] text-white' : 'text-[#003B24]'
              }`}
            >
              vs AI Bot
            </button>
            <button
              type="button"
              onClick={() => resetBoard('pvp')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'pvp' ? 'bg-[#008A2E] text-white' : 'text-[#003B24]'
              }`}
            >
              2 Players
            </button>
          </div>
          <button
            type="button"
            onClick={() => resetBoard(mode)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="text-center text-sm font-semibold text-[#003B24]">
        {result.winner === 'Draw'
          ? 'Round Draw!'
          : result.winner
          ? `${result.winner === 'X' ? 'Player X' : mode === 'ai' ? 'AI Bot (O)' : 'Player O'} Wins!`
          : botThinking
          ? 'AI Bot is thinking...'
          : `Turn: ${turn}`}
      </div>

      <div className="mx-auto w-full max-w-[320px] grid grid-cols-3 gap-2.5">
        {board.map((cell, idx) => {
          const isWinCell = result.line.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellClick(idx)}
              aria-label={`Square ${idx + 1} ${cell || 'empty'}`}
              className={`aspect-square rounded-xl border text-3xl font-display font-bold flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
                isWinCell
                  ? 'bg-[#FFD43B] border-[#003B24] text-[#003B24]'
                  : cell === 'X'
                  ? 'bg-[#EAF7E8] border-[#008A2E]/40 text-[#008A2E]'
                  : cell === 'O'
                  ? 'bg-[#003B24] border-[#003B24] text-[#FFD43B]'
                  : 'bg-white border-[#003B24]/20 hover:bg-[#EAF7E8]/50'
              }`}
            >
              {cell}
            </button>
          );
        })}
      </div>

      {result.winner ? (
        <div className="text-center">
          <button
            type="button"
            onClick={() => resetBoard(mode)}
            className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            Next Round
          </button>
        </div>
      ) : null}
    </div>
  );
}

// 8. WHACK-A-TARGET
export function WhackAMoleGame({
  muted,
  bestScore,
  onGameStart,
  onGameEnd,
}: GameInstanceProps) {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [isGoldTarget, setIsGoldTarget] = useState(false);
  const scoreRef = useRef(0);
  const startTimeRef = useRef<number>(Date.now());

  const startGame = () => {
    scoreRef.current = 0;
    setScore(0);
    setTimeLeft(30);
    setActiveSlot(Math.floor(Math.random() * 9));
    setIsGoldTarget(false);
    startTimeRef.current = Date.now();
    setPhase('PLAYING');
    onGameStart();
  };

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const countdown = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(countdown);
          setActiveSlot(null);
          setPhase('GAME_OVER');
          playWinFx(muted);
          const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          onGameEnd(scoreRef.current, dur, true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const hop = window.setInterval(() => {
      setActiveSlot(Math.floor(Math.random() * 9));
      setIsGoldTarget(Math.random() < 0.25);
    }, 680);

    return () => {
      window.clearInterval(countdown);
      window.clearInterval(hop);
    };
  }, [muted, onGameEnd, phase]);

  const strikeSlot = (idx: number) => {
    if (phase !== 'PLAYING' || idx !== activeSlot) return;
    const pts = isGoldTarget ? 25 : 10;
    scoreRef.current += pts;
    setScore(scoreRef.current);
    setActiveSlot(null);
    playScoreFx(muted);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#EAF7E8] border border-[#003B24]/12">
        <div className="flex items-center gap-5 text-sm">
          <div>
            <span className="text-xs text-[#003B24]/65 block">Score</span>
            <span className="font-mono-num font-bold text-lg text-[#003B24]">{score}</span>
          </div>
          <div>
            <span className="text-xs text-[#003B24]/65 block">Time Left</span>
            <span className="font-mono-num font-bold text-lg text-[#003B24]">{timeLeft}s</span>
          </div>
          <div>
            <span className="text-xs text-[#003B24]/65 block">Best</span>
            <span className="font-mono-num font-bold text-lg text-[#008A2E]">
              {Math.max(bestScore, score)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={startGame}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{phase === 'TITLE_MENU' ? 'Start Round' : 'Restart'}</span>
        </button>
      </div>

      <div className="relative mx-auto w-full max-w-[340px] grid grid-cols-3 gap-3 p-4 rounded-xl bg-[#003B24]/10 border border-[#003B24]/15">
        {Array.from({ length: 9 }).map((_, idx) => {
          const isActive = activeSlot === idx && phase === 'PLAYING';
          return (
            <button
              key={idx}
              type="button"
              onPointerDown={() => strikeSlot(idx)}
              aria-label={isActive ? 'Hit active target' : `Slot ${idx + 1}`}
              className={`aspect-square rounded-xl border-2 flex flex-col items-center justify-center transition-transform cursor-pointer touch-manipulation select-none ${
                isActive
                  ? isGoldTarget
                    ? 'bg-[#FFD43B] border-[#003B24] text-[#003B24] scale-95'
                    : 'bg-[#008A2E] border-[#003B24] text-white scale-95'
                  : 'bg-white border-[#003B24]/15 text-[#003B24]/25'
              }`}
            >
              {isActive ? (
                <>
                  <Zap className="w-7 h-7" aria-hidden="true" />
                  <span className="font-mono-num text-[11px] font-bold mt-1">
                    {isGoldTarget ? '+25' : '+10'}
                  </span>
                </>
              ) : (
                <span className="w-3 h-3 rounded-full bg-[#003B24]/15" />
              )}
            </button>
          );
        })}

        {phase !== 'PLAYING' ? (
          <div className="absolute inset-0 bg-[#003B24]/85 rounded-xl flex flex-col items-center justify-center p-6 text-center text-white">
            <h3 className="font-display text-2xl font-bold mb-2">
              {phase === 'TITLE_MENU' ? 'Whack-a-Target' : 'Time Up!'}
            </h3>
            <p className="text-xs text-white/80 mb-5 max-w-xs">
              {phase === 'GAME_OVER'
                ? `Final Score: ${score}.`
                : 'Tap emerald targets (+10) and bonus golden targets (+25) before the 30-second timer runs out.'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm cursor-pointer"
            >
              {phase === 'GAME_OVER' ? 'Play Again' : 'Start Round'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
