import {
  Archive,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Grid3X3,
  Loader2,
  Puzzle,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { buildShareUrl } from '../../lib/share.ts';
import type { DailyPuzzleDay, DailyPuzzlePayload } from '../../types.ts';
import { ShareModalTrigger } from '../UniversalShare.tsx';

interface PuzzleZoneViewProps {
  onBackToStore: () => void;
}

const PUZZLE_PROGRESS_KEY = 'geniebazar_daily_puzzle_scores_v1';

interface SavedPuzzleResult {
  sudokuSolved: boolean;
  mathScore: number;
  wordScore: number;
}

function readPuzzleResults(): Record<string, SavedPuzzleResult> {
  try {
    const raw = window.localStorage.getItem(PUZZLE_PROGRESS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, SavedPuzzleResult>;
  } catch {
    // ignore storage errors
  }
  return {};
}

export function PuzzleZoneView({ onBackToStore }: PuzzleZoneViewProps) {
  const [payload, setPayload] = useState<DailyPuzzlePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [activeTab, setActiveTab] = useState<'sudoku' | 'math' | 'word'>('sudoku');

  const [resultsByDate, setResultsByDate] = useState<Record<string, SavedPuzzleResult>>(
    () => readPuzzleResults()
  );

  // Sudoku interactive state
  const [sudokuGrid, setSudokuGrid] = useState<number[][]>([]);
  const [sudokuFeedback, setSudokuFeedback] = useState('');

  // Math inputs
  const [mathInputs, setMathInputs] = useState<Record<string, string>>({});
  const [mathChecked, setMathChecked] = useState<Record<string, boolean>>({});
  const [mathHintId, setMathHintId] = useState<string | null>(null);

  // Word Scramble inputs
  const [wordInputs, setWordInputs] = useState<Record<string, string>>({});
  const [wordChecked, setWordChecked] = useState<Record<string, boolean>>({});
  const [wordHintId, setWordHintId] = useState<string | null>(null);

  const loadPuzzles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/features/puzzle');
      const data = (await res.json()) as DailyPuzzlePayload & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Unable to load Puzzle Zone.');
      setPayload(data);
      setSelectedDate((prev) =>
        prev &&
        (data.today.date === prev || data.archive.some((a) => a.date === prev))
          ? prev
          : data.today.date
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Puzzle Zone.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPuzzles();
  }, [loadPuzzles]);

  const activeDay: DailyPuzzleDay | null = payload
    ? payload.today.date === selectedDate
      ? payload.today
      : payload.archive.find((d) => d.date === selectedDate) || payload.today
    : null;

  useEffect(() => {
    if (!activeDay) return;
    setSudokuGrid(activeDay.sudoku.given.map((row) => [...row]));
    setSudokuFeedback('');
    setMathInputs({});
    setMathChecked({});
    setWordInputs({});
    setWordChecked({});
  }, [activeDay]);

  const saveDayResult = (date: string, patch: Partial<SavedPuzzleResult>) => {
    const cur = resultsByDate[date] || {
      sudokuSolved: false,
      mathScore: 0,
      wordScore: 0,
    };
    const next = {
      ...resultsByDate,
      [date]: { ...cur, ...patch },
    };
    setResultsByDate(next);
    try {
      window.localStorage.setItem(PUZZLE_PROGRESS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  if (loading) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 flex flex-col items-center justify-center text-[#003B24]">
        <Loader2 className="w-8 h-8 animate-spin text-[#008A2E] mb-3" />
        <p className="font-display font-semibold text-sm">Loading Daily Puzzle Zone...</p>
      </main>
    );
  }

  if (error || !payload || !activeDay) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm text-red-700">{error || 'Puzzle Zone unavailable.'}</p>
        <button
          type="button"
          onClick={loadPuzzles}
          className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold cursor-pointer"
        >
          Retry
        </button>
      </main>
    );
  }

  if (!payload.enabled) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#003B24]">Puzzle Zone</h1>
        <p className="text-sm text-[#003B24]/70">
          Puzzle Zone is currently turned off by Admin.
        </p>
        <button
          type="button"
          onClick={onBackToStore}
          className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold cursor-pointer"
        >
          Back to Shop
        </button>
      </main>
    );
  }

  const dayResult = resultsByDate[activeDay.date] || {
    sudokuSolved: false,
    mathScore: 0,
    wordScore: 0,
  };
  const totalDayScore =
    (dayResult.sudokuSolved ? 100 : 0) + dayResult.mathScore + dayResult.wordScore;

  const handleCheckSudoku = () => {
    const sol = activeDay.sudoku.solution;
    let emptyCount = 0;
    let wrongCount = 0;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const val = sudokuGrid[r]?.[c] || 0;
        if (val === 0) emptyCount++;
        else if (val !== sol[r][c]) wrongCount++;
      }
    }
    if (wrongCount > 0) {
      setSudokuFeedback(`${wrongCount} cell(s) do not match yet. Check rows and 2×3 boxes!`);
    } else if (emptyCount > 0) {
      setSudokuFeedback(`Looking good! ${emptyCount} cell(s) still empty.`);
    } else {
      setSudokuFeedback('Congratulations! Daily Sudoku solved (+100 pts)!');
      saveDayResult(activeDay.date, { sudokuSolved: true });
    }
  };

  const handleCheckMath = () => {
    const nextChecked: Record<string, boolean> = {};
    let correct = 0;
    for (const item of activeDay.math) {
      const val = Number(mathInputs[item.id]);
      const ok = mathInputs[item.id] !== undefined && mathInputs[item.id] !== '' && val === item.answer;
      nextChecked[item.id] = ok;
      if (ok) correct++;
    }
    setMathChecked(nextChecked);
    saveDayResult(activeDay.date, { mathScore: correct * 20 });
  };

  const handleCheckWords = () => {
    const nextChecked: Record<string, boolean> = {};
    let correct = 0;
    for (const item of activeDay.wordPuzzle) {
      const guess = (wordInputs[item.id] || '').trim().toUpperCase();
      const ok = guess === item.answer.toUpperCase();
      nextChecked[item.id] = ok;
      if (ok) correct++;
    }
    setWordChecked(nextChecked);
    saveDayResult(activeDay.date, { wordScore: correct * 25 });
  };

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#003B24] via-[#045232] to-[#007036] text-white p-5 sm:p-8 border border-[#008A2E]/50 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD43B]/15 border border-[#FFD43B]/35 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#FFD43B]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Puzzle Zone · Daily Brain Challenges</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Puzzle className="w-7 h-7 text-[#FFD43B] shrink-0" />
              <span>Puzzle Zone ({activeDay.date})</span>
            </h1>
            <p className="text-xs sm:text-sm text-white/85">
              Fresh daily Sudoku, Math Challenges, and Word Puzzles published every day. Old daily challenges are automatically deleted after 3 days.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-xl bg-white/12 border border-white/15 px-4 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Total Score</span>
              <span className="font-mono-num text-xl font-bold text-[#FFD43B]">
                {totalDayScore}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/15 px-4 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Sudoku</span>
              <span className="font-mono-num text-sm sm:text-base font-bold text-[#4ADE80]">
                {dayResult.sudokuSolved ? 'Solved' : 'Open'}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/15 px-4 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Math + Word</span>
              <span className="font-mono-num text-xl font-bold text-white">
                {dayResult.mathScore + dayResult.wordScore}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Date & Challenge Mode Switcher */}
      <section className="bg-white border border-[#003B24]/15 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('sudoku')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === 'sudoku'
                ? 'bg-[#008A2E] text-white'
                : 'bg-[#EAF7E8] text-[#003B24]'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>Daily Sudoku</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('math')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === 'math'
                ? 'bg-[#008A2E] text-white'
                : 'bg-[#EAF7E8] text-[#003B24]'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Math Challenge</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('word')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === 'word'
                ? 'bg-[#008A2E] text-white'
                : 'bg-[#EAF7E8] text-[#003B24]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Word Scramble</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(payload.today.date)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              activeDay.date === payload.today.date
                ? 'bg-[#FFD43B] text-[#003B24] font-bold'
                : 'bg-[#EAF7E8]/60 text-[#003B24]'
            }`}
          >
            Today ({payload.today.date})
          </button>
          {payload.archive.map((a) => (
            <button
              key={a.date}
              type="button"
              onClick={() => setSelectedDate(a.date)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                activeDay.date === a.date
                  ? 'bg-[#003B24] text-white'
                  : 'bg-slate-100 text-[#003B24]'
              }`}
            >
              <Archive className="w-3 h-3" />
              <span>{a.date}</span>
            </button>
          ))}
          <ShareModalTrigger
            url={buildShareUrl({ view: 'puzzle' })}
            title={`Puzzle Zone (${activeDay.date}) — GENIE BAZAR`}
            text={
              totalDayScore > 0
                ? `GENIE BAZAR Puzzle Zone-এ আমার স্কোর ${totalDayScore} pts! আপনিও Sudoku, Math ও Word Puzzle সমাধান করুন:`
                : 'GENIE BAZAR Puzzle Zone-এ আজকের Sudoku, Math ও Word Puzzle সমাধান করুন:'
            }
            label="Share"
            modalTag="পাজল জোন শেয়ার"
            variant="solid-green"
            size="xs"
            ariaLabel="Share Puzzle Zone page"
          />
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Shop</span>
          </button>
        </div>
      </section>

      {/* SUDOKU TAB */}
      {activeTab === 'sudoku' ? (
        <section className="bg-white border border-[#003B24]/15 rounded-2xl p-5 sm:p-7 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-[#003B24]">
                Daily 6×6 Sudoku
              </h2>
              <p className="text-xs text-[#003B24]/70">
                Fill every row, column, and 2×3 shaded box with numbers 1 to 6 without repeating.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSudokuGrid(activeDay.sudoku.given.map((r) => [...r]));
                  setSudokuFeedback('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={handleCheckSudoku}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Check Solution</span>
              </button>
            </div>
          </div>

          <div className="max-w-[360px] mx-auto grid grid-cols-6 gap-1.5 p-2.5 rounded-2xl bg-[#EAF7E8]/60 border-2 border-[#003B24]/20">
            {sudokuGrid.map((row, r) =>
              row.map((val, c) => {
                const isGiven = activeDay.sudoku.given[r][c] !== 0;
                const boxAlt = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
                return (
                  <input
                    key={`${r}-${c}`}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    readOnly={isGiven}
                    value={val === 0 ? '' : String(val)}
                    onChange={(e) => {
                      const d = Number(e.target.value.replace(/[^1-6]/g, ''));
                      setSudokuGrid((prev) =>
                        prev.map((gr, rr) =>
                          rr === r
                            ? gr.map((gc, cc) => (cc === c ? (d >= 1 && d <= 6 ? d : 0) : gc))
                            : gr
                        )
                      );
                    }}
                    className={`aspect-square w-full text-center rounded-lg font-mono-num text-lg font-bold border focus:outline-none focus:ring-2 focus:ring-[#008A2E] ${
                      isGiven
                        ? 'bg-[#003B24] text-[#FFD43B] border-[#003B24]'
                        : boxAlt
                        ? 'bg-white text-[#003B24] border-[#003B24]/20'
                        : 'bg-[#EAF7E8] text-[#003B24] border-[#003B24]/20'
                    }`}
                  />
                );
              })
            )}
          </div>

          {sudokuFeedback ? (
            <p className="text-center text-xs sm:text-sm font-semibold text-[#003B24] bg-[#EAF7E8] border border-[#008A2E]/30 rounded-xl px-4 py-3 max-w-md mx-auto">
              {sudokuFeedback}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* MATH CHALLENGE TAB */}
      {activeTab === 'math' ? (
        <section className="bg-white border border-[#003B24]/15 rounded-2xl p-5 sm:p-7 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-[#003B24]">
                Daily Math Challenge (+20 pts each)
              </h2>
              <p className="text-xs text-[#003B24]/70">
                Solve all 5 daily math puzzles and check your score.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCheckMath}
              className="px-4 py-2 rounded-xl bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
            >
              Submit Math Answers
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeDay.math.map((m, idx) => {
              const checked = mathChecked[m.id];
              return (
                <div
                  key={m.id}
                  className="rounded-xl bg-[#EAF7E8]/45 border border-[#003B24]/12 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#008A2E]">Problem #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => setMathHintId(mathHintId === m.id ? null : m.id)}
                      className="text-[11px] font-semibold text-[#003B24]/70 hover:underline cursor-pointer"
                    >
                      {mathHintId === m.id ? 'Hide Hint' : 'Hint'}
                    </button>
                  </div>
                  <p className="font-display font-bold text-base text-[#003B24]">{m.prompt}</p>
                  {mathHintId === m.id ? (
                    <p className="text-xs text-[#003B24]/75 bg-white px-3 py-1.5 rounded-lg border border-[#003B24]/10">
                      {m.hint}
                    </p>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={mathInputs[m.id] || ''}
                      onChange={(e) =>
                        setMathInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="Enter answer..."
                      className="flex-1 h-10 px-3 rounded-lg bg-white border border-[#003B24]/20 font-mono-num text-sm focus:border-[#008A2E] focus:outline-none"
                    />
                    {checked === true ? (
                      <span className="text-xs font-bold text-[#008A2E]">Correct!</span>
                    ) : checked === false ? (
                      <span className="text-xs font-bold text-rose-600">Try again</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* WORD SCRAMBLE TAB */}
      {activeTab === 'word' ? (
        <section className="bg-white border border-[#003B24]/15 rounded-2xl p-5 sm:p-7 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-[#003B24]">
                Daily Word Puzzle (+25 pts each)
              </h2>
              <p className="text-xs text-[#003B24]/70">
                Unscramble each set of letters to reveal the hidden word.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCheckWords}
              className="px-4 py-2 rounded-xl bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
            >
              Check Words
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeDay.wordPuzzle.map((w) => {
              const checked = wordChecked[w.id];
              return (
                <div
                  key={w.id}
                  className="rounded-xl bg-[#EAF7E8]/45 border border-[#003B24]/12 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded bg-white border border-[#003B24]/15 text-[11px] font-bold text-[#008A2E]">
                      {w.category}
                    </span>
                    <button
                      type="button"
                      onClick={() => setWordHintId(wordHintId === w.id ? null : w.id)}
                      className="text-[11px] font-semibold text-[#003B24]/70 hover:underline cursor-pointer"
                    >
                      {wordHintId === w.id ? 'Hide Clue' : 'Show Clue'}
                    </button>
                  </div>
                  <p className="font-mono-num text-xl font-bold tracking-[0.22em] text-[#003B24]">
                    {w.scrambled}
                  </p>
                  {wordHintId === w.id ? (
                    <p className="text-xs text-[#003B24]/75 bg-white px-3 py-1.5 rounded-lg border border-[#003B24]/10">
                      Clue: {w.hint}
                    </p>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={wordInputs[w.id] || ''}
                      onChange={(e) =>
                        setWordInputs((prev) => ({ ...prev, [w.id]: e.target.value }))
                      }
                      placeholder="Unscrambled word..."
                      className="flex-1 h-10 px-3 rounded-lg bg-white border border-[#003B24]/20 text-sm uppercase focus:border-[#008A2E] focus:outline-none"
                    />
                    {checked === true ? (
                      <span className="text-xs font-bold text-[#008A2E]">Correct!</span>
                    ) : checked === false ? (
                      <span className="text-xs font-bold text-rose-600">Try again</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </main>
  );
}
