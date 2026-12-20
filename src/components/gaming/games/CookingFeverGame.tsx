import { Flame, RotateCcw, Sparkles, Trash2, UtensilsCrossed } from 'lucide-react';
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

type DishId = 'burger' | 'fries' | 'soda';

interface CustomerSlot {
  id: number;
  name: string;
  avatarBg: string;
  wants: DishId[];
  fulfilled: DishId[];
  patience: number;
  maxPatience: number;
}

interface CookerSlot {
  id: number;
  dish: DishId;
  state: 'empty' | 'cooking' | 'ready' | 'burnt';
  progress: number; // 0..100 ready, >155 burnt (burger/fries)
}

const DISH_INFO: Record<DishId, { label: string; emoji: string; badge: string; cookMs: number }> = {
  burger: { label: 'Burger', emoji: '🍔', badge: 'bg-amber-100 border-amber-400', cookMs: 2400 },
  fries: { label: 'Fries', emoji: '🍟', badge: 'bg-yellow-100 border-yellow-400', cookMs: 2000 },
  soda: { label: 'Soda', emoji: '🥤', badge: 'bg-sky-100 border-sky-400', cookMs: 1200 },
};

const CUSTOMER_NAMES = ['Amina', 'Rafi', 'Nadia', 'Tanvir', 'Zara', 'Kabir', 'Mahi'];
const AVATAR_COLORS = ['#EA580C', '#0284C7', '#E11D48', '#D97706', '#7C3AED'];

function makeCustomer(id: number): CustomerSlot {
  const combos: DishId[][] = [
    ['burger'],
    ['fries', 'soda'],
    ['burger', 'soda'],
    ['burger', 'fries'],
    ['burger', 'fries', 'soda'],
    ['soda'],
  ];
  const wants = combos[Math.floor(Math.random() * combos.length)];
  return {
    id,
    name: CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)],
    avatarBg: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    wants,
    fulfilled: [],
    patience: 22,
    maxPatience: 22,
  };
}

const INITIAL_STATIONS: CookerSlot[] = [
  { id: 0, dish: 'burger', state: 'empty', progress: 0 },
  { id: 1, dish: 'burger', state: 'empty', progress: 0 },
  { id: 2, dish: 'fries', state: 'empty', progress: 0 },
  { id: 3, dish: 'soda', state: 'empty', progress: 0 },
];

export function CookingFeverGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [timeLeft, setTimeLeft] = useState(90);
  const [score, setScore] = useState(0);
  const [servedCount, setServedCount] = useState(0);
  const [customers, setCustomers] = useState<Array<CustomerSlot | null>>([null, null, null]);
  const [stations, setStations] = useState<CookerSlot[]>(INITIAL_STATIONS);
  const [hintText, setHintText] = useState('Tap any station to start cooking!');

  const nextCustomerId = useRef(1);
  const startedAtRef = useRef(Date.now());
  const reportedRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const scoreRef = useRef(0);
  scoreRef.current = score;

  const endShift = useCallback(
    (finalScore: number, completed: boolean) => {
      if (reportedRef.current) return;
      reportedRef.current = true;
      setStatus('over');
      const dur = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
      if (completed) playWinFx(mutedRef.current);
      else playGameOverFx(mutedRef.current);
      onGameEnd(finalScore, dur, completed);
    },
    [onGameEnd]
  );

  const startShift = useCallback(() => {
    if (lockedRef.current) return;
    nextCustomerId.current = 1;
    setScore(0);
    scoreRef.current = 0;
    setServedCount(0);
    setTimeLeft(90);
    setStations(INITIAL_STATIONS.map((s) => ({ ...s })));
    setCustomers([
      makeCustomer(nextCustomerId.current++),
      makeCustomer(nextCustomerId.current++),
      null,
    ]);
    setHintText('Cook burgers, fries & soda, then tap a customer who ordered them!');
    setStatus('playing');
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    onGameStart();
  }, [onGameStart]);

  useEffect(() => {
    if (locked && status === 'playing') {
      setStatus('over');
    }
  }, [locked, status]);

  // Main 100ms kitchen simulation tick
  useEffect(() => {
    if (status !== 'playing') return;

    const interval = window.setInterval(() => {
      setStations((prev) =>
        prev.map((st) => {
          if (st.state !== 'cooking' && st.state !== 'ready') return st;
          const step = (100 / DISH_INFO[st.dish].cookMs) * 100;
          const nextProg = st.progress + step;
          if (st.dish !== 'soda' && nextProg >= 165) {
            return { ...st, state: 'burnt', progress: 165 };
          }
          if (nextProg >= 100) {
            return { ...st, state: 'ready', progress: nextProg };
          }
          return { ...st, progress: nextProg };
        })
      );

      setCustomers((prev) =>
        prev.map((c) => {
          if (!c) {
            if (Math.random() < 0.06) {
              return makeCustomer(nextCustomerId.current++);
            }
            return null;
          }
          const nextPatience = c.patience - 0.1;
          if (nextPatience <= 0) {
            playGameOverFx(mutedRef.current);
            setScore((s) => Math.max(0, s - 20));
            return null;
          }
          return { ...c, patience: nextPatience };
        })
      );
    }, 100);

    return () => window.clearInterval(interval);
  }, [status]);

  // 1s shift clock
  useEffect(() => {
    if (status !== 'playing') return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          endShift(scoreRef.current, true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [endShift, status]);

  const handleStationClick = (stationId: number) => {
    if (status !== 'playing') return;
    const st = stations.find((s) => s.id === stationId);
    if (!st) return;

    if (st.state === 'empty') {
      playMoveFx(mutedRef.current);
      setStations((prev) =>
        prev.map((s) => (s.id === stationId ? { ...s, state: 'cooking', progress: 0 } : s))
      );
      return;
    }

    if (st.state === 'burnt') {
      playMoveFx(mutedRef.current);
      setScore((s) => Math.max(0, s - 15));
      setHintText('Cleared burnt food (-15 pts). Keep an eye on the grill!');
      setStations((prev) =>
        prev.map((s) => (s.id === stationId ? { ...s, state: 'empty', progress: 0 } : s))
      );
      return;
    }

    if (st.state === 'ready') {
      // Auto-deliver to the most impatient waiting customer who needs this dish!
      let targetSlot = -1;
      let lowestPatience = Infinity;
      customers.forEach((c, idx) => {
        if (!c) return;
        const neededCount = c.wants.filter((w) => w === st.dish).length;
        const haveCount = c.fulfilled.filter((f) => f === st.dish).length;
        if (neededCount > haveCount && c.patience < lowestPatience) {
          lowestPatience = c.patience;
          targetSlot = idx;
        }
      });

      if (targetSlot < 0) {
        setHintText(`Nobody needs ${DISH_INFO[st.dish].label} right now!`);
        return;
      }

      serveDishToCustomer(targetSlot, stationId, st.dish);
    }
  };

  const serveDishToCustomer = (slotIdx: number, stationId: number, dish: DishId) => {
    const cust = customers[slotIdx];
    if (!cust) return;

    const updatedFulfilled = [...cust.fulfilled, dish];
    const isComplete = cust.wants.every(
      (w) =>
        updatedFulfilled.filter((f) => f === w).length >=
        cust.wants.filter((x) => x === w).length
    );

    setStations((prev) =>
      prev.map((s) => (s.id === stationId ? { ...s, state: 'empty', progress: 0 } : s))
    );

    if (isComplete) {
      const tip = Math.round(cust.patience * 3);
      const earned = cust.wants.length * 45 + tip;
      setScore((s) => s + earned);
      setServedCount((c) => c + 1);
      setHintText(`Served ${cust.name}! +${earned} pts (incl. speed tip!)`);
      playWinFx(mutedRef.current);
      setCustomers((prev) => prev.map((c, idx) => (idx === slotIdx ? null : c)));
    } else {
      setScore((s) => s + 25);
      playScoreFx(mutedRef.current);
      setCustomers((prev) =>
        prev.map((c, idx) =>
          idx === slotIdx && c ? { ...c, fulfilled: updatedFulfilled } : c
        )
      );
    }
  };

  const handleCustomerClick = (slotIdx: number) => {
    if (status !== 'playing') return;
    const cust = customers[slotIdx];
    if (!cust) return;

    // Find any ready station matching an unfulfilled item for this guest
    const matchStation = stations.find((st) => {
      if (st.state !== 'ready') return false;
      const needed = cust.wants.filter((w) => w === st.dish).length;
      const have = cust.fulfilled.filter((f) => f === st.dish).length;
      return needed > have;
    });

    if (matchStation) {
      serveDishToCustomer(slotIdx, matchStation.id, matchStation.dish);
    } else {
      setHintText(`Cook ${cust.wants.map((w) => DISH_INFO[w].label).join(' + ')} first!`);
    }
  };

  return (
    <div className="space-y-4">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#3E1D0C]/90 border border-orange-400/35 rounded-xl px-4 py-3 text-amber-50">
        <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold">
          <span>
            Score: <strong className="font-mono-num text-orange-300">{score}</strong>
          </span>
          <span>
            Served: <strong className="font-mono-num text-white">{servedCount}</strong>
          </span>
          <span>
            Time: <strong className="font-mono-num text-amber-300">{timeLeft}s</strong>
          </span>
          <span className="hidden sm:inline text-amber-100/80">
            Best: <strong className="font-mono-num text-amber-300">{Math.max(bestScore, score)}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={startShift}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 text-stone-950 text-xs font-bold hover:bg-orange-400 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restart Shift</span>
        </button>
      </div>

      {/* Bistro Arena */}
      <div className="relative rounded-2xl border-2 border-orange-400/40 bg-gradient-to-b from-amber-50 via-orange-50 to-amber-100/80 p-4 sm:p-6 space-y-5 shadow-lg">
        <div className="text-xs font-semibold text-stone-800 bg-white/90 border border-orange-200 rounded-lg px-3 py-2 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-orange-500 shrink-0" />
          <span>{hintText}</span>
        </div>

        {/* 3 Customer Counter Slots */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {customers.map((cust, idx) => {
            if (!cust) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="h-36 rounded-2xl border-2 border-dashed border-orange-900/20 bg-white/55 flex items-center justify-center text-xs text-stone-500 font-medium"
                >
                  Waiting for next guest...
                </div>
              );
            }
            const pct = Math.max(0, Math.round((cust.patience / cust.maxPatience) * 100));
            return (
              <button
                key={`guest-${cust.id}`}
                type="button"
                onClick={() => handleCustomerClick(idx)}
                className="text-left rounded-2xl bg-white border-2 border-orange-200 p-3.5 shadow-sm hover:border-orange-500 transition-all cursor-pointer flex flex-col justify-between h-36"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center"
                      style={{ backgroundColor: cust.avatarBg }}
                    >
                      {cust.name[0]}
                    </span>
                    <span className="font-display font-bold text-sm text-stone-900">
                      {cust.name}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-stone-600">
                    {Math.ceil(cust.patience)}s
                  </span>
                </div>

                {/* Order Items */}
                <div className="flex items-center gap-2 flex-wrap my-1">
                  {cust.wants.map((w, wIdx) => {
                    const occurrencesBefore = cust.wants
                      .slice(0, wIdx)
                      .filter((x) => x === w).length;
                    const done =
                      cust.fulfilled.filter((f) => f === w).length > occurrencesBefore;
                    return (
                      <span
                        key={wIdx}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold ${
                          done
                            ? 'bg-emerald-100 border-emerald-500 text-emerald-900 line-through opacity-60'
                            : DISH_INFO[w].badge
                        }`}
                      >
                        <span>{DISH_INFO[w].emoji}</span>
                        <span>{DISH_INFO[w].label}</span>
                      </span>
                    );
                  })}
                </div>

                {/* Patience Bar */}
                <div className="w-full h-2 rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      pct > 50 ? 'bg-emerald-500' : pct > 25 ? 'bg-amber-400' : 'bg-rose-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Kitchen Counter Stations */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-2 border-t border-orange-900/15">
          {stations.map((st) => {
            const info = DISH_INFO[st.dish];
            const pct = Math.min(100, Math.round(st.progress));
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => handleStationClick(st.id)}
                className={`rounded-2xl p-4 border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-between gap-2 min-h-[126px] ${
                  st.state === 'empty'
                    ? 'bg-white border-orange-200 hover:border-orange-500'
                    : st.state === 'cooking'
                    ? 'bg-amber-50 border-amber-400'
                    : st.state === 'ready'
                    ? 'bg-orange-50 border-orange-500 ring-2 ring-orange-400/50 animate-pulse'
                    : 'bg-rose-50 border-rose-500'
                }`}
              >
                <span className="text-3xl leading-none" aria-hidden="true">
                  {st.state === 'burnt' ? '💨' : info.emoji}
                </span>
                <div>
                  <p className="font-display font-bold text-sm text-stone-900">
                    {info.label}
                  </p>
                  <p className="text-[11px] font-semibold mt-0.5 text-stone-600">
                    {st.state === 'empty'
                      ? `Tap to Prepare`
                      : st.state === 'cooking'
                      ? `Cooking... ${pct}%`
                      : st.state === 'ready'
                      ? 'Ready! Tap to Serve'
                      : 'Burnt! Tap to Trash'}
                  </p>
                </div>
                {st.state !== 'empty' ? (
                  <div className="w-full h-1.5 rounded-full bg-black/10 overflow-hidden">
                    <div
                      className={`h-full ${
                        st.state === 'burnt'
                          ? 'bg-rose-600'
                          : st.state === 'ready'
                          ? 'bg-orange-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] text-orange-600 font-bold">
                    {st.dish === 'burger' ? <Flame className="w-3 h-3" /> : null}
                    {st.state === 'empty' ? 'Station Idle' : <Trash2 className="w-3 h-3" />}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {status !== 'playing' ? (
          <div className="absolute inset-0 rounded-2xl bg-[#2C1509]/82 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white gb-game-fade-in">
            <UtensilsCrossed className="w-12 h-12 text-orange-400 mb-3" />
            <h3 className="font-display text-2xl font-bold text-amber-200">
              {status === 'over' ? 'Shift Complete!' : 'Cooking Fever: Bistro'}
            </h3>
            <p className="text-sm text-amber-50/85 mt-1 max-w-sm">
              {status === 'over'
                ? `Guests Served: ${servedCount} · Final Score: ${score} pts`
                : 'Grill burgers, cook fries, pour drinks, and serve waiting guests fast for speed tips!'}
            </p>
            <button
              type="button"
              onClick={startShift}
              className="mt-5 px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 text-stone-950 font-bold text-sm hover:brightness-110 cursor-pointer"
            >
              {status === 'over' ? 'Play Next Shift' : 'Open Bistro'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
