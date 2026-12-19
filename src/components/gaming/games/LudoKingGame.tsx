import { Dices, RotateCcw, Trophy, Users } from 'lucide-react';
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

type PlayerId = 0 | 1 | 2 | 3; // 0 = Emerald (You), 1 = Red AI, 2 = Gold AI, 3 = Blue AI

interface PlayerConfig {
  id: PlayerId;
  name: string;
  color: string;
  dark: string;
  light: string;
  startTrack: number;
  homeCol: Array<[number, number]>;
  yardSpots: Array<[number, number]>;
}

const OUTER_TRACK: Array<[number, number]> = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const PLAYERS: Record<PlayerId, PlayerConfig> = {
  0: {
    id: 0,
    name: 'You (Green)',
    color: '#16A34A',
    dark: '#14532D',
    light: '#DCFCE7',
    startTrack: 39,
    homeCol: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
    yardSpots: [[10.7, 1.7], [10.7, 3.3], [12.3, 1.7], [12.3, 3.3]],
  },
  1: {
    id: 1,
    name: 'Ruby Bot',
    color: '#E11D48',
    dark: '#881337',
    light: '#FFE4E6',
    startTrack: 0,
    homeCol: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    yardSpots: [[1.7, 1.7], [1.7, 3.3], [3.3, 1.7], [3.3, 3.3]],
  },
  2: {
    id: 2,
    name: 'Gold Bot',
    color: '#F59E0B',
    dark: '#78350F',
    light: '#FEF3C7',
    startTrack: 13,
    homeCol: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    yardSpots: [[1.7, 10.7], [1.7, 12.3], [3.3, 10.7], [3.3, 12.3]],
  },
  3: {
    id: 3,
    name: 'Sky Bot',
    color: '#0284C7',
    dark: '#0C4A6E',
    light: '#E0F2FE',
    startTrack: 26,
    homeCol: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    yardSpots: [[10.7, 10.7], [10.7, 12.3], [12.3, 10.7], [12.3, 12.3]],
  },
};

function getTrackIndex(pid: PlayerId, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (PLAYERS[pid].startTrack + progress) % 52;
}

function getTokenGridCoord(pid: PlayerId, tokenIdx: number, progress: number): [number, number] {
  if (progress < 0) {
    return PLAYERS[pid].yardSpots[tokenIdx];
  }
  if (progress <= 50) {
    const idx = (PLAYERS[pid].startTrack + progress) % 52;
    return [OUTER_TRACK[idx][0], OUTER_TRACK[idx][1]];
  }
  if (progress <= 55) {
    return PLAYERS[pid].homeCol[progress - 51];
  }
  const finishOffsets: Record<PlayerId, [number, number]> = {
    0: [8.05, 7],
    1: [7, 5.95],
    2: [5.95, 7],
    3: [7, 8.05],
  };
  const [fr, fc] = finishOffsets[pid];
  const jitter = (tokenIdx - 1.5) * 0.28;
  return pid === 0 || pid === 2 ? [fr, fc + jitter] : [fr + jitter, fc];
}

const BOARD_PX = 540;
const CELL = BOARD_PX / 15;

export function LudoKingGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<'duel' | 'royal'>('duel');
  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [winner, setWinner] = useState<PlayerId | null>(null);
  const [tokens, setTokens] = useState<Record<PlayerId, number[]>>({
    0: [-1, -1, -1, -1],
    1: [-1, -1, -1, -1],
    2: [-1, -1, -1, -1],
    3: [-1, -1, -1, -1],
  });
  const [turn, setTurn] = useState<PlayerId>(0);
  const [dice, setDice] = useState<number>(6);
  const [hasRolled, setHasRolled] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [score, setScore] = useState(0);
  const [message, setMessage] = useState('Choose a mode and tap Roll Dice to start!');

  const startedAtRef = useRef<number>(Date.now());
  const reportedRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const activePlayers: PlayerId[] = mode === 'duel' ? [0, 2] : [0, 1, 2, 3];

  const getMovableTokens = useCallback(
    (pid: PlayerId, diceVal: number, currentTokens: Record<PlayerId, number[]>) => {
      const list: number[] = [];
      currentTokens[pid].forEach((prog, idx) => {
        if (prog === -1 && diceVal === 6) list.push(idx);
        else if (prog >= 0 && prog + diceVal <= 56) list.push(idx);
      });
      return list;
    },
    []
  );

  const finishMatch = useCallback(
    (winPid: PlayerId, finalScore: number) => {
      if (reportedRef.current) return;
      reportedRef.current = true;
      setWinner(winPid);
      setStatus('over');
      const dur = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
      if (winPid === 0) {
        playWinFx(mutedRef.current);
      } else {
        playGameOverFx(mutedRef.current);
      }
      onGameEnd(finalScore, dur, winPid === 0);
    },
    [onGameEnd]
  );

  const startNewGame = useCallback(
    (selectedMode: 'duel' | 'royal' = mode) => {
      if (lockedRef.current) return;
      setMode(selectedMode);
      setTokens({
        0: [-1, -1, -1, -1],
        1: [-1, -1, -1, -1],
        2: [-1, -1, -1, -1],
        3: [-1, -1, -1, -1],
      });
      setTurn(0);
      setDice(6);
      setHasRolled(false);
      setRolling(false);
      setWinner(null);
      setScore(0);
      setStatus('playing');
      setMessage('Your turn! Tap Roll Dice.');
      startedAtRef.current = Date.now();
      reportedRef.current = false;
      onGameStart();
    },
    [mode, onGameStart]
  );

  const advanceTurn = useCallback(
    (currentPid: PlayerId, bonus: boolean) => {
      if (bonus) {
        setHasRolled(false);
        setMessage(
          currentPid === 0
            ? 'Bonus roll! Tap Roll Dice again!'
            : `${PLAYERS[currentPid].name} gets a bonus roll!`
        );
        return;
      }
      const order: PlayerId[] = mode === 'duel' ? [0, 2] : [0, 1, 2, 3];
      const nextIdx = (order.indexOf(currentPid) + 1) % order.length;
      const nextPid = order[nextIdx];
      setTurn(nextPid);
      setHasRolled(false);
      setMessage(
        nextPid === 0 ? 'Your turn! Tap Roll Dice.' : `${PLAYERS[nextPid].name} is rolling...`
      );
    },
    [mode]
  );

  const applyMove = useCallback(
    (pid: PlayerId, tokenIdx: number, diceVal: number) => {
      const nextTokens: Record<PlayerId, number[]> = {
        0: [...tokens[0]],
        1: [...tokens[1]],
        2: [...tokens[2]],
        3: [...tokens[3]],
      };

      const prevProg = nextTokens[pid][tokenIdx];
      const nextProg = prevProg === -1 ? 0 : prevProg + diceVal;
      nextTokens[pid][tokenIdx] = nextProg;

      let captured = false;
      let deltaScore = 0;
      if (pid === 0) {
        deltaScore += prevProg === -1 ? 25 : diceVal * 10;
      }

      const landedTrack = getTrackIndex(pid, nextProg);
      if (landedTrack !== null && !SAFE_INDICES.has(landedTrack)) {
        for (const oppId of activePlayers) {
          if (oppId === pid) continue;
          nextTokens[oppId].forEach((oppProg, oppIdx) => {
            const oppTrack = getTrackIndex(oppId, oppProg);
            if (oppTrack === landedTrack) {
              nextTokens[oppId][oppIdx] = -1;
              captured = true;
            }
          });
        }
      }

      const reachedHome = nextProg === 56;
      if (pid === 0) {
        if (captured) deltaScore += 150;
        if (reachedHome) deltaScore += 250;
      }

      const updatedScore = score + deltaScore;
      setTokens(nextTokens);
      if (deltaScore > 0) setScore(updatedScore);

      if (captured || reachedHome) {
        playScoreFx(mutedRef.current);
      } else {
        playMoveFx(mutedRef.current);
      }

      const allFinished = nextTokens[pid].every((p) => p === 56);
      if (allFinished) {
        const finalScore = pid === 0 ? updatedScore + 600 : updatedScore;
        if (pid === 0) setScore(finalScore);
        setMessage(`${PLAYERS[pid].name} wins the Ludo crown!`);
        finishMatch(pid, finalScore);
        return;
      }

      const bonus = diceVal === 6 || captured || reachedHome;
      if (captured) {
        setMessage(
          pid === 0
            ? 'Captured rival token! +150 pts & bonus roll!'
            : `${PLAYERS[pid].name} captured a token!`
        );
      } else if (reachedHome) {
        setMessage(
          pid === 0
            ? 'Token reached Home! +250 pts & bonus roll!'
            : `${PLAYERS[pid].name} brought a token home!`
        );
      }
      advanceTurn(pid, bonus);
    },
    [activePlayers, advanceTurn, finishMatch, score, tokens]
  );

  const handleRollDice = useCallback(() => {
    if (status !== 'playing' || rolling || hasRolled || lockedRef.current) return;
    setRolling(true);
    playMoveFx(mutedRef.current);

    window.setTimeout(() => {
      const val = Math.floor(Math.random() * 6) + 1;
      setDice(val);
      setRolling(false);
      setHasRolled(true);

      const movable = getMovableTokens(turn, val, tokens);
      if (movable.length === 0) {
        setMessage(
          turn === 0
            ? `Rolled ${val} — no valid moves.`
            : `${PLAYERS[turn].name} rolled ${val} — no moves.`
        );
        window.setTimeout(() => {
          advanceTurn(turn, false);
        }, 550);
        return;
      }

      if (turn === 0 && movable.length === 1) {
        setMessage(`Rolled ${val}! Moving your token...`);
        window.setTimeout(() => {
          applyMove(0, movable[0], val);
        }, 320);
        return;
      }

      if (turn === 0) {
        setMessage(`Rolled ${val}! Tap a highlighted green token to move.`);
      }
    }, 260);
  }, [advanceTurn, applyMove, getMovableTokens, hasRolled, rolling, status, tokens, turn]);

  // AI Turn automation
  useEffect(() => {
    if (status !== 'playing' || turn === 0 || winner !== null || lockedRef.current) return;

    if (!hasRolled && !rolling) {
      const t = window.setTimeout(() => {
        handleRollDice();
      }, 480);
      return () => window.clearTimeout(t);
    }

    if (hasRolled && !rolling) {
      const movable = getMovableTokens(turn, dice, tokens);
      if (movable.length > 0) {
        const t = window.setTimeout(() => {
          // Smart AI priority: capture > reach home > leave yard > furthest ahead
          let chosen = movable[0];
          let bestWeight = -999;
          for (const idx of movable) {
            const prog = tokens[turn][idx];
            const nextProg = prog === -1 ? 0 : prog + dice;
            let weight = nextProg;
            if (prog === -1) weight += 80;
            if (nextProg === 56) weight += 200;
            const trackIdx = getTrackIndex(turn, nextProg);
            if (trackIdx !== null) {
              if (SAFE_INDICES.has(trackIdx)) weight += 35;
              else {
                for (const opp of activePlayers) {
                  if (opp !== turn && tokens[opp].some((op) => getTrackIndex(opp, op) === trackIdx)) {
                    weight += 160;
                  }
                }
              }
            }
            if (weight > bestWeight) {
              bestWeight = weight;
              chosen = idx;
            }
          }
          applyMove(turn, chosen, dice);
        }, 520);
        return () => window.clearTimeout(t);
      }
    }
  }, [activePlayers, applyMove, dice, getMovableTokens, handleRollDice, hasRolled, rolling, status, tokens, turn, winner]);

  // Draw the 15x15 Ludo Board on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, BOARD_PX, BOARD_PX);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

    // Classic Ludo track grid
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.22)';
    ctx.lineWidth = 1;
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        ctx.strokeRect(c * CELL, r * CELL, CELL, CELL);
      }
    }

    // Home Stretches + Start Squares
    const paintCell = (r: number, c: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.fillRect(c * CELL + 0.5, r * CELL + 0.5, CELL - 1, CELL - 1);
    };

    PLAYERS[1].homeCol.forEach(([r, c]) => paintCell(r, c, PLAYERS[1].color));
    paintCell(6, 1, PLAYERS[1].color);

    PLAYERS[2].homeCol.forEach(([r, c]) => paintCell(r, c, PLAYERS[2].color));
    paintCell(1, 8, PLAYERS[2].color);

    PLAYERS[3].homeCol.forEach(([r, c]) => paintCell(r, c, PLAYERS[3].color));
    paintCell(8, 13, PLAYERS[3].color);

    PLAYERS[0].homeCol.forEach(([r, c]) => paintCell(r, c, PLAYERS[0].color));
    paintCell(13, 6, PLAYERS[0].color);

    // Safe Stars
    for (const idx of SAFE_INDICES) {
      const [r, c] = OUTER_TRACK[idx];
      const cx = (c + 0.5) * CELL;
      const cy = (r + 0.5) * CELL;
      ctx.save();
      ctx.fillStyle = [0, 13, 26, 39].includes(idx) ? 'rgba(255,255,255,0.85)' : '#F59E0B';
      ctx.font = `bold ${Math.round(CELL * 0.56)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', cx, cy + 1);
      ctx.restore();
    }

    // 4 Corner Yards
    const drawYard = (r0: number, c0: number, p: PlayerConfig, active: boolean) => {
      const x = c0 * CELL;
      const y = r0 * CELL;
      const w = 6 * CELL;
      ctx.fillStyle = active ? p.color : '#E2E8F0';
      ctx.fillRect(x, y, w, w);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(x + CELL * 0.85, y + CELL * 0.85, w - CELL * 1.7, w - CELL * 1.7, 14);
      ctx.fill();
      ctx.strokeStyle = active ? p.dark : '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.stroke();

      p.yardSpots.forEach(([sr, sc]) => {
        ctx.beginPath();
        ctx.arc((sc + 0.5) * CELL, (sr + 0.5) * CELL, CELL * 0.54, 0, Math.PI * 2);
        ctx.fillStyle = active ? p.light : '#F1F5F9';
        ctx.fill();
        ctx.strokeStyle = active ? p.color : '#CBD5E1';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    };

    drawYard(0, 0, PLAYERS[1], activePlayers.includes(1));
    drawYard(0, 9, PLAYERS[2], activePlayers.includes(2));
    drawYard(9, 0, PLAYERS[0], true);
    drawYard(9, 9, PLAYERS[3], activePlayers.includes(3));

    // Center 3x3 Home Triangles
    const cx = 7.5 * CELL;
    const cy = 7.5 * CELL;
    const xL = 6 * CELL;
    const xR = 9 * CELL;
    const yT = 6 * CELL;
    const yB = 9 * CELL;

    const tri = (pts: Array<[number, number]>, color: string) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };
    tri([[xL, yT], [cx, cy], [xL, yB]], PLAYERS[1].color);
    tri([[xL, yT], [xR, yT], [cx, cy]], PLAYERS[2].color);
    tri([[xR, yT], [xR, yB], [cx, cy]], PLAYERS[3].color);
    tri([[xL, yB], [xR, yB], [cx, cy]], PLAYERS[0].color);

    // Draw all active player tokens (offset stacked tokens slightly)
    const movableHuman =
      status === 'playing' && turn === 0 && hasRolled
        ? new Set(getMovableTokens(0, dice, tokens))
        : new Set<number>();

    const coordCounts = new Map<string, number>();
    const drawnQueue: Array<{ pid: PlayerId; idx: number; r: number; c: number; prog: number }> = [];
    for (const pid of activePlayers) {
      tokens[pid].forEach((prog, idx) => {
        const [r, c] = getTokenGridCoord(pid, idx, prog);
        const key = `${r.toFixed(1)},${c.toFixed(1)}`;
        const count = coordCounts.get(key) || 0;
        coordCounts.set(key, count + 1);
        const spread = prog >= 0 && prog < 56 ? (count % 4) * 0.12 - 0.06 : 0;
        drawnQueue.push({ pid, idx, r: r + spread, c: c + spread, prog });
      });
    }

    for (const item of drawnQueue) {
      const tx = (item.c + 0.5) * CELL;
      const ty = (item.r + 0.5) * CELL;
      const p = PLAYERS[item.pid];
      const highlight = item.pid === 0 && movableHuman.has(item.idx);

      if (highlight) {
        ctx.beginPath();
        ctx.arc(tx, ty, CELL * 0.48, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 212, 59, 0.55)';
        ctx.fill();
        ctx.strokeStyle = '#FFD43B';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(tx, ty + 2, CELL * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(tx, ty, CELL * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, CELL * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    }
  }, [activePlayers, dice, getMovableTokens, hasRolled, status, tokens, turn]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (status !== 'playing' || turn !== 0 || !hasRolled || rolling) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * BOARD_PX;
    const clickY = ((e.clientY - rect.top) / rect.height) * BOARD_PX;

    const movable = getMovableTokens(0, dice, tokens);
    let bestIdx = -1;
    let bestDist = CELL * 0.95;

    for (const idx of movable) {
      const [r, c] = getTokenGridCoord(0, idx, tokens[0][idx]);
      const tx = (c + 0.5) * CELL;
      const ty = (r + 0.5) * CELL;
      const dist = Math.hypot(clickX - tx, clickY - ty);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    }

    if (bestIdx >= 0) {
      applyMove(0, bestIdx, dice);
    }
  };

  const movableHuman =
    status === 'playing' && turn === 0 && hasRolled
      ? getMovableTokens(0, dice, tokens)
      : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_1fr] gap-5 items-start">
      <div className="relative rounded-2xl overflow-hidden border-2 border-amber-400/50 bg-[#3B151A] p-2 sm:p-3 shadow-xl">
        <canvas
          ref={canvasRef}
          width={BOARD_PX}
          height={BOARD_PX}
          onClick={handleCanvasClick}
          className="w-full h-auto aspect-square rounded-xl border border-amber-300/40 cursor-pointer touch-manipulation bg-[#FFFDF7]"
        />

        {status !== 'playing' ? (
          <div className="absolute inset-0 bg-[#2D1216]/82 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white gb-game-fade-in">
            {winner !== null ? (
              <Trophy className="w-12 h-12 text-amber-400 mb-3" />
            ) : (
              <Dices className="w-12 h-12 text-amber-400 mb-3" />
            )}
            <h3 className="font-display text-2xl font-bold text-amber-200">
              {winner === 0
                ? 'Victory! Ludo Champion!'
                : winner !== null
                ? `${PLAYERS[winner].name} Wins!`
                : 'Ludo King Royal'}
            </h3>
            <p className="text-sm text-amber-50/85 mt-1 max-w-sm">
              {winner !== null
                ? `Final Score: ${score} pts · Best: ${Math.max(bestScore, score)} pts`
                : 'Roll 6 to enter tokens, land on ★ safe tiles, capture rivals for bonus rolls, and race home!'}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => startNewGame('duel')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 text-[#2D1216] font-bold text-sm hover:bg-amber-300 cursor-pointer shadow"
              >
                <Users className="w-4 h-4" />
                <span>Play 1v1 Duel</span>
              </button>
              <button
                type="button"
                onClick={() => startNewGame('royal')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-sm hover:bg-rose-500 border border-amber-300/35 cursor-pointer shadow"
              >
                <Trophy className="w-4 h-4" />
                <span>Play 4-Player</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Interactive Royal Dice & Match Control Panel */}
      <div className="bg-[#3B151A] border border-amber-400/30 rounded-2xl p-5 space-y-5 text-amber-50 shadow-lg">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold text-amber-200/75 uppercase tracking-wider">
              Match Score
            </span>
            <p className="font-mono-num text-2xl font-bold text-amber-400">{score}</p>
          </div>
          <div className="text-right">
            <span className="text-xs font-semibold text-amber-200/75 uppercase tracking-wider">
              Best Score
            </span>
            <p className="font-mono-num text-xl font-bold text-white">
              {Math.max(bestScore, score)}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#270D11] border border-amber-400/25 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-100/75">Current Turn</span>
            <span
              className="px-2.5 py-1 rounded-full text-xs font-bold text-white"
              style={{ backgroundColor: PLAYERS[turn].color }}
            >
              {PLAYERS[turn].name}
            </span>
          </div>
          <p className="text-xs sm:text-sm font-medium text-amber-50 min-h-[2.25rem]">
            {message}
          </p>

          <div className="flex items-center gap-4 pt-1">
            <div
              className={`w-16 h-16 rounded-2xl border-2 border-amber-400/60 bg-gradient-to-br from-white to-amber-100 flex items-center justify-center font-mono-num text-3xl font-extrabold text-[#3B151A] shadow-inner ${
                rolling ? 'animate-bounce' : ''
              }`}
            >
              {dice}
            </div>
            <button
              type="button"
              disabled={status !== 'playing' || turn !== 0 || hasRolled || rolling}
              onClick={handleRollDice}
              className="flex-1 h-14 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#2D1216] font-display font-bold text-base hover:brightness-110 disabled:opacity-45 cursor-pointer shadow-sm inline-flex items-center justify-center gap-2"
            >
              <Dices className="w-5 h-5" />
              <span>{rolling ? 'Rolling...' : hasRolled && turn === 0 ? 'Pick Token' : 'Roll Dice'}</span>
            </button>
          </div>

          {movableHuman.length > 0 ? (
            <div className="pt-2 border-t border-amber-400/20 flex flex-wrap gap-2">
              <span className="text-[11px] font-semibold text-amber-200/80 w-full">
                Quick-pick movable token:
              </span>
              {movableHuman.map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => applyMove(0, idx, dice)}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 text-[#2D1216] text-xs font-bold hover:bg-amber-300 cursor-pointer"
                >
                  Token #{idx + 1} ({tokens[0][idx] === -1 ? 'Enter' : `${tokens[0][idx]}→${tokens[0][idx] + dice}`})
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Player Progress Bars */}
        <div className="space-y-2">
          {activePlayers.map((pid) => {
            const done = tokens[pid].filter((p) => p === 56).length;
            return (
              <div
                key={pid}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#270D11] border border-amber-400/15 text-xs"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-amber-50">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: PLAYERS[pid].color }}
                  />
                  {PLAYERS[pid].name}
                </span>
                <span className="font-mono-num font-bold text-amber-300">
                  {done}/4 Home
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => startNewGame(mode)}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-amber-400/35 bg-[#270D11] text-xs font-semibold text-amber-200 hover:bg-amber-400/15 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restart Match</span>
        </button>
      </div>
    </div>
  );
}
