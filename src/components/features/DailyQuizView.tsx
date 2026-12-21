import {
  Archive,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { buildShareUrl } from '../../lib/share.ts';
import type { DailyQuizDay, DailyQuizPayload } from '../../types.ts';
import { ShareModalTrigger } from '../UniversalShare.tsx';

interface DailyQuizViewProps {
  onBackToStore: () => void;
}

const QUIZ_SCORES_KEY = 'geniebazar_daily_quiz_scores_v1';

function readSavedQuizAnswers(): Record<string, Record<string, number>> {
  try {
    const raw = window.localStorage.getItem(QUIZ_SCORES_KEY);
    if (raw) return JSON.parse(raw) as Record<string, Record<string, number>>;
  } catch {
    // ignore storage errors
  }
  return {};
}

export function DailyQuizView({ onBackToStore }: DailyQuizViewProps) {
  const [payload, setPayload] = useState<DailyQuizPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [answersByDate, setAnswersByDate] = useState<
    Record<string, Record<string, number>>
  >(() => readSavedQuizAnswers());

  const loadQuiz = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/features/quiz');
      const data = (await res.json()) as DailyQuizPayload & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Unable to load Daily Quiz.');
      setPayload(data);
      setSelectedDate((prev) =>
        prev &&
        (data.today.date === prev || data.archive.some((a) => a.date === prev))
          ? prev
          : data.today.date
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Daily Quiz.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuiz();
  }, [loadQuiz]);

  const activeDay: DailyQuizDay | null = payload
    ? payload.today.date === selectedDate
      ? payload.today
      : payload.archive.find((d) => d.date === selectedDate) || payload.today
    : null;

  const dayAnswers = activeDay ? answersByDate[activeDay.date] || {} : {};
  const answeredCount = activeDay
    ? activeDay.questions.filter((q) => dayAnswers[q.id] !== undefined).length
    : 0;
  const correctCount = activeDay
    ? activeDay.questions.filter((q) => dayAnswers[q.id] === q.correctIndex).length
    : 0;
  const scorePoints = correctCount * 10;

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (!activeDay || dayAnswers[questionId] !== undefined) return;
    const next = {
      ...answersByDate,
      [activeDay.date]: {
        ...dayAnswers,
        [questionId]: optionIdx,
      },
    };
    setAnswersByDate(next);
    try {
      window.localStorage.setItem(QUIZ_SCORES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleResetDay = () => {
    if (!activeDay) return;
    const next = { ...answersByDate };
    delete next[activeDay.date];
    setAnswersByDate(next);
    try {
      window.localStorage.setItem(QUIZ_SCORES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  if (loading) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 flex flex-col items-center justify-center text-[#003B24]">
        <Loader2 className="w-8 h-8 animate-spin text-[#008A2E] mb-3" />
        <p className="font-display font-semibold text-sm">Loading Daily Quiz...</p>
      </main>
    );
  }

  if (error || !payload || !activeDay) {
    return (
      <main className="max-w-[1360px] mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm text-red-700 font-medium">{error || 'Quiz unavailable.'}</p>
        <button
          type="button"
          onClick={loadQuiz}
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
        <h1 className="font-display text-2xl font-bold text-[#003B24]">Daily Quiz</h1>
        <p className="text-sm text-[#003B24]/70">
          Daily Quiz is currently turned off by Admin.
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

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
      {/* Header Hero Banner matching website theme */}
      <section className="rounded-2xl bg-gradient-to-br from-[#003B24] via-[#045232] to-[#007036] text-white p-5 sm:p-8 border border-[#008A2E]/50 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD43B]/15 border border-[#FFD43B]/35 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#FFD43B]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Daily Quiz · General Knowledge &amp; Islamic</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <BookOpen className="w-7 h-7 text-[#FFD43B] shrink-0" />
              <span>Daily Quiz ({activeDay.date})</span>
            </h1>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              New Islamic &amp; General Knowledge quiz automatically published every day. Past quizzes stay in the 3-day archive before auto-deletion.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-xl bg-white/12 border border-white/15 px-4 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Score</span>
              <span className="font-mono-num text-xl font-bold text-[#FFD43B]">
                {scorePoints}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/15 px-4 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Correct</span>
              <span className="font-mono-num text-xl font-bold text-[#4ADE80]">
                {correctCount}/{activeDay.questions.length}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/15 px-4 py-3 text-center">
              <span className="text-[11px] text-white/75 block">Answered</span>
              <span className="font-mono-num text-xl font-bold text-white">
                {answeredCount}/{activeDay.questions.length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Date Switcher (Today + 3-Day Archive) & Actions */}
      <section className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#003B24]/15 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(payload.today.date)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              activeDay.date === payload.today.date
                ? 'bg-[#008A2E] text-white'
                : 'bg-[#EAF7E8] text-[#003B24] hover:bg-[#d5efd1]'
            }`}
          >
            Today ({payload.today.date})
          </button>
          {payload.archive.map((arch) => (
            <button
              key={arch.date}
              type="button"
              onClick={() => setSelectedDate(arch.date)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                activeDay.date === arch.date
                  ? 'bg-[#003B24] text-white'
                  : 'bg-[#EAF7E8]/60 text-[#003B24] hover:bg-[#EAF7E8]'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{arch.date}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ShareModalTrigger
            url={buildShareUrl({ view: 'quiz' })}
            title={`Daily Quiz (${activeDay.date}) — GENIE BAZAR`}
            text={
              answeredCount > 0
                ? `GENIE BAZAR Daily Quiz-এ আমার স্কোর ${scorePoints} pts (${correctCount}/${activeDay.questions.length})! আপনিও অংশ নিন:`
                : `GENIE BAZAR-এ আজকের Islamic & General Knowledge কুইজে অংশ নিন:`
            }
            label="Share Quiz"
            modalTag="ডেইলি কুইজ শেয়ার করুন"
            variant="solid-green"
            size="sm"
            ariaLabel="Share Daily Quiz page"
          />
          <button
            type="button"
            onClick={handleResetDay}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry Quiz</span>
          </button>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Shop</span>
          </button>
        </div>
      </section>

      {/* Completion Summary Banner */}
      {answeredCount === activeDay.questions.length && activeDay.questions.length > 0 ? (
        <section className="rounded-2xl bg-[#EAF7E8] border-2 border-[#008A2E] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-8 h-8 text-[#008A2E] shrink-0" />
            <div>
              <h2 className="font-display font-bold text-lg text-[#003B24]">
                Quiz Completed! Your Score: {scorePoints} pts ({correctCount}/
                {activeDay.questions.length} Correct)
              </h2>
              <p className="text-xs text-[#003B24]/75">{activeDay.sourceNote}</p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Question Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {activeDay.questions.map((q, idx) => {
          const picked = dayAnswers[q.id];
          const hasPicked = picked !== undefined;
          const isCorrect = picked === q.correctIndex;

          return (
            <article
              key={q.id}
              className="bg-white border border-[#003B24]/15 rounded-2xl p-5 space-y-4 shadow-sm flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      q.category === 'Islamic'
                        ? 'bg-[#EAF7E8] text-[#008A2E] border-[#008A2E]/25'
                        : 'bg-amber-50 text-amber-900 border-amber-300/60'
                    }`}
                  >
                    {q.category}
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#003B24]/60">
                    Q{idx + 1}
                  </span>
                </div>

                <h2 className="font-display font-bold text-base text-[#003B24] leading-snug">
                  {q.question}
                </h2>

                <div className="space-y-2 pt-1">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = picked === optIdx;
                    const isRightOption = optIdx === q.correctIndex;
                    let btnClass =
                      'bg-[#EAF7E8]/45 border-[#003B24]/15 text-[#003B24] hover:bg-[#EAF7E8]';
                    if (hasPicked) {
                      if (isRightOption) {
                        btnClass =
                          'bg-[#008A2E] border-[#008A2E] text-white font-semibold';
                      } else if (isSelected && !isRightOption) {
                        btnClass = 'bg-rose-600 border-rose-600 text-white';
                      } else {
                        btnClass =
                          'bg-slate-50 border-slate-200 text-[#003B24]/55';
                      }
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={hasPicked}
                        onClick={() => handleSelectOption(q.id, optIdx)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${btnClass}`}
                      >
                        <span>{opt}</span>
                        {hasPicked && isRightOption ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : hasPicked && isSelected && !isRightOption ? (
                          <XCircle className="w-4 h-4 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {hasPicked ? (
                <p
                  className={`text-xs rounded-xl px-3.5 py-2.5 border ${
                    isCorrect
                      ? 'bg-[#EAF7E8] border-[#008A2E]/25 text-[#003B24]'
                      : 'bg-amber-50 border-amber-200 text-[#003B24]'
                  }`}
                >
                  <strong>{isCorrect ? 'Correct (+10 pts): ' : 'Explanation: '}</strong>
                  {q.explanation}
                </p>
              ) : null}
            </article>
          );
        })}
      </section>
    </main>
  );
}
