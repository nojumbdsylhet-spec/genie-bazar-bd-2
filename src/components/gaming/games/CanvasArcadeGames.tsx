import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playGameOverFx, playMoveFx, playScoreFx, playWinFx } from '../../../lib/gameAudio.ts';

export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export interface GameInstanceProps {
  muted: boolean;
  bestScore: number;
  onGameStart: () => void;
  onGameEnd: (score: number, durationSeconds: number, completed: boolean) => void;
}

// 1. SNAKE CLASSIC
export function SnakeGame({
  muted,
  bestScore,
  onGameStart,
  onGameEnd,
}: GameInstanceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const phaseRef = useRef<GamePhase>('TITLE_MENU');
  const startTimeRef = useRef<number>(0);

  const gridSize = 20;
  const snakeRef = useRef<Array<{ x: number; y: number }>>([
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ]);
  const dirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const nextDirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const foodRef = useRef<{ x: number; y: number }>({ x: 15, y: 10 });
  const scoreRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const spawnFood = useCallback(() => {
    let candidate = {
      x: Math.floor(Math.random() * gridSize),
      y: Math.floor(Math.random() * gridSize),
    };
    while (snakeRef.current.some((s) => s.x === candidate.x && s.y === candidate.y)) {
      candidate = {
        x: Math.floor(Math.random() * gridSize),
        y: Math.floor(Math.random() * gridSize),
      };
    }
    foodRef.current = candidate;
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const cell = w / gridSize;

    ctx.fillStyle = '#062619';
    ctx.fillRect(0, 0, w, w);

    ctx.strokeStyle = 'rgba(234, 247, 232, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= gridSize; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, w);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(w, i * cell);
      ctx.stroke();
    }

    // Golden Food
    const food = foodRef.current;
    ctx.fillStyle = '#FFD43B';
    ctx.beginPath();
    ctx.arc(
      food.x * cell + cell / 2,
      food.y * cell + cell / 2,
      cell * 0.38,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Snake
    snakeRef.current.forEach((seg, idx) => {
      ctx.fillStyle = idx === 0 ? '#22C55E' : '#008A2E';
      ctx.fillRect(seg.x * cell + 2, seg.y * cell + 2, cell - 4, cell - 4);
    });
  }, []);

  const startGame = useCallback(() => {
    snakeRef.current = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    scoreRef.current = 0;
    setScore(0);
    spawnFood();
    startTimeRef.current = Date.now();
    phaseRef.current = 'PLAYING';
    setPhase('PLAYING');
    onGameStart();
    draw();
  }, [draw, onGameStart, spawnFood]);

  const setDirection = useCallback((dx: number, dy: number) => {
    if (phaseRef.current !== 'PLAYING') return;
    const cur = dirRef.current;
    if (cur.x === -dx && cur.y === -dy) return;
    nextDirRef.current = { x: dx, y: dy };
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'PLAYING') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setDirection(0, -1);
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setDirection(0, 1);
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setDirection(-1, 0);
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setDirection(1, 0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setDirection]);

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const speed = Math.max(75, 135 - Math.floor(score / 30) * 8);
    const timer = window.setInterval(() => {
      if (phaseRef.current !== 'PLAYING') return;
      dirRef.current = nextDirRef.current;
      const head = snakeRef.current[0];
      const next = { x: head.x + dirRef.current.x, y: head.y + dirRef.current.y };

      if (
        next.x < 0 ||
        next.x >= gridSize ||
        next.y < 0 ||
        next.y >= gridSize ||
        snakeRef.current.some((s) => s.x === next.x && s.y === next.y)
      ) {
        phaseRef.current = 'GAME_OVER';
        setPhase('GAME_OVER');
        playGameOverFx(muted);
        const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        onGameEnd(scoreRef.current, dur, true);
        return;
      }

      const updated = [next, ...snakeRef.current];
      if (next.x === foodRef.current.x && next.y === foodRef.current.y) {
        scoreRef.current += 10;
        setScore(scoreRef.current);
        playScoreFx(muted);
        spawnFood();
      } else {
        updated.pop();
      }
      snakeRef.current = updated;
      draw();
    }, speed);

    return () => window.clearInterval(timer);
  }, [draw, muted, onGameEnd, phase, score, spawnFood]);

  const togglePause = () => {
    if (phase === 'PLAYING') {
      phaseRef.current = 'PAUSED';
      setPhase('PAUSED');
    } else if (phase === 'PAUSED') {
      phaseRef.current = 'PLAYING';
      setPhase('PLAYING');
    }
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
        <div className="flex items-center gap-2">
          {phase === 'PLAYING' || phase === 'PAUSED' ? (
            <button
              type="button"
              onClick={togglePause}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#003B24]/20 bg-white text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
            >
              {phase === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{phase === 'PAUSED' ? 'Resume' : 'Pause'}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={startGame}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{phase === 'TITLE_MENU' ? 'Start Game' : 'Restart'}</span>
          </button>
        </div>
      </div>

      <div
        className="relative mx-auto w-full max-w-[400px] aspect-square rounded-xl overflow-hidden border border-[#003B24]/20 bg-[#062619] touch-none select-none"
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
          if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            setDirection(dx > 0 ? 1 : -1, 0);
          } else {
            setDirection(0, dy > 0 ? 1 : -1);
          }
        }}
      >
        <canvas ref={canvasRef} width={400} height={400} className="w-full h-full block" />
        {phase !== 'PLAYING' ? (
          <div className="absolute inset-0 bg-[#003B24]/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
            <h3 className="font-display text-2xl font-bold mb-2">
              {phase === 'TITLE_MENU'
                ? 'Snake Classic'
                : phase === 'PAUSED'
                ? 'Game Paused'
                : 'Game Over'}
            </h3>
            <p className="text-xs text-white/80 mb-5 max-w-xs">
              {phase === 'GAME_OVER'
                ? `Final Score: ${score}. Eat golden apples to grow longer.`
                : 'Use Arrow Keys, WASD, swipe, or the directional pad below.'}
            </p>
            <button
              type="button"
              onClick={phase === 'PAUSED' ? togglePause : startGame}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm hover:bg-white transition-colors cursor-pointer"
            >
              {phase === 'PAUSED' ? 'Resume Game' : phase === 'GAME_OVER' ? 'Play Again' : 'Start Game'}
            </button>
          </div>
        ) : null}
      </div>

      {/* Touch & Click D-Pad */}
      <div className="flex flex-col items-center gap-1.5 select-none">
        <button
          type="button"
          onClick={() => setDirection(0, -1)}
          aria-label="Move Up"
          className="w-13 h-11 rounded-lg bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center text-[#003B24] active:bg-[#008A2E] active:text-white cursor-pointer touch-manipulation"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDirection(-1, 0)}
            aria-label="Move Left"
            className="w-13 h-11 rounded-lg bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center text-[#003B24] active:bg-[#008A2E] active:text-white cursor-pointer touch-manipulation"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setDirection(0, 1)}
            aria-label="Move Down"
            className="w-13 h-11 rounded-lg bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center text-[#003B24] active:bg-[#008A2E] active:text-white cursor-pointer touch-manipulation"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setDirection(1, 0)}
            aria-label="Move Right"
            className="w-13 h-11 rounded-lg bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center text-[#003B24] active:bg-[#008A2E] active:text-white cursor-pointer touch-manipulation"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// 2. BRICK BREAKER
export function BrickBreakerGame({
  muted,
  bestScore,
  onGameStart,
  onGameEnd,
}: GameInstanceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [won, setWon] = useState(false);
  const phaseRef = useRef<GamePhase>('TITLE_MENU');
  const startTimeRef = useRef<number>(0);

  const stateRef = useRef({
    paddleX: 200,
    paddleW: 86,
    ballX: 240,
    ballY: 290,
    dx: 3.1,
    dy: -3.2,
    score: 0,
    lives: 3,
    keys: { left: false, right: false },
    bricks: [] as Array<{ x: number; y: number; w: number; h: number; alive: boolean; color: string }>,
  });

  const initBricks = () => {
    const colors = ['#008A2E', '#16A34A', '#FFD43B', '#EAF7E8'];
    const list: Array<{ x: number; y: number; w: number; h: number; alive: boolean; color: string }> = [];
    const cols = 8;
    const rows = 4;
    const bw = 50;
    const bh = 16;
    const gap = 6;
    const offsetX = (480 - (cols * bw + (cols - 1) * gap)) / 2;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        list.push({
          x: offsetX + c * (bw + gap),
          y: 36 + r * (bh + gap),
          w: bw,
          h: bh,
          alive: true,
          color: colors[r % colors.length],
        });
      }
    }
    return list;
  };

  const drawScene = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const s = stateRef.current;
    ctx.fillStyle = '#062619';
    ctx.fillRect(0, 0, 480, 360);

    // Bricks
    s.bricks.forEach((b) => {
      if (!b.alive) return;
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    });

    // Paddle
    ctx.fillStyle = '#FFD43B';
    ctx.fillRect(s.paddleX, 332, s.paddleW, 12);

    // Ball
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(s.ballX, s.ballY, 7, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const startGame = useCallback(() => {
    stateRef.current = {
      paddleX: 197,
      paddleW: 86,
      ballX: 240,
      ballY: 310,
      dx: 3.1 * (Math.random() > 0.5 ? 1 : -1),
      dy: -3.2,
      score: 0,
      lives: 3,
      keys: { left: false, right: false },
      bricks: initBricks(),
    };
    setScore(0);
    setLives(3);
    setWon(false);
    startTimeRef.current = Date.now();
    phaseRef.current = 'PLAYING';
    setPhase('PLAYING');
    onGameStart();
    drawScene();
  }, [drawScene, onGameStart]);

  useEffect(() => {
    stateRef.current.bricks = initBricks();
    drawScene();
  }, [drawScene]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        stateRef.current.keys.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        stateRef.current.keys.right = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        stateRef.current.keys.left = false;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        stateRef.current.keys.right = false;
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    let rafId = 0;

    const tick = () => {
      if (phaseRef.current !== 'PLAYING') return;
      const s = stateRef.current;

      if (s.keys.left) s.paddleX = Math.max(0, s.paddleX - 6);
      if (s.keys.right) s.paddleX = Math.min(480 - s.paddleW, s.paddleX + 6);

      s.ballX += s.dx;
      s.ballY += s.dy;

      if (s.ballX <= 7 || s.ballX >= 473) {
        s.dx = -s.dx;
        playMoveFx(muted);
      }
      if (s.ballY <= 7) {
        s.dy = -s.dy;
        playMoveFx(muted);
      }

      // Paddle bounce
      if (
        s.dy > 0 &&
        s.ballY >= 325 &&
        s.ballY <= 338 &&
        s.ballX >= s.paddleX - 4 &&
        s.ballX <= s.paddleX + s.paddleW + 4
      ) {
        const hitPos = (s.ballX - (s.paddleX + s.paddleW / 2)) / (s.paddleW / 2);
        s.dx = hitPos * 4.4;
        s.dy = -Math.abs(s.dy);
        playMoveFx(muted);
      }

      // Bricks collision
      for (const b of s.bricks) {
        if (!b.alive) continue;
        if (
          s.ballX + 6 >= b.x &&
          s.ballX - 6 <= b.x + b.w &&
          s.ballY + 6 >= b.y &&
          s.ballY - 6 <= b.y + b.h
        ) {
          b.alive = false;
          s.dy = -s.dy;
          s.score += 15;
          setScore(s.score);
          playScoreFx(muted);
          break;
        }
      }

      if (s.bricks.every((b) => !b.alive)) {
        phaseRef.current = 'GAME_OVER';
        setWon(true);
        setPhase('GAME_OVER');
        playWinFx(muted);
        const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        onGameEnd(s.score, dur, true);
        drawScene();
        return;
      }

      if (s.ballY > 366) {
        s.lives -= 1;
        setLives(s.lives);
        if (s.lives <= 0) {
          phaseRef.current = 'GAME_OVER';
          setPhase('GAME_OVER');
          playGameOverFx(muted);
          const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          onGameEnd(s.score, dur, true);
          drawScene();
          return;
        }
        s.ballX = 240;
        s.ballY = 290;
        s.dx = 3.0 * (Math.random() > 0.5 ? 1 : -1);
        s.dy = -3.1;
      }

      drawScene();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [drawScene, muted, onGameEnd, phase]);

  const movePaddlePointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas || phaseRef.current !== 'PLAYING') return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = 480 / rect.width;
    const x = (clientX - rect.left) * scaleX - stateRef.current.paddleW / 2;
    stateRef.current.paddleX = Math.max(0, Math.min(480 - stateRef.current.paddleW, x));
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
            <span className="text-xs text-[#003B24]/65 block">Lives</span>
            <span className="font-mono-num font-bold text-lg text-[#003B24]">{lives}</span>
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
          <span>{phase === 'TITLE_MENU' ? 'Start Game' : 'Restart'}</span>
        </button>
      </div>

      <div className="relative mx-auto w-full max-w-[520px] aspect-[4/3] rounded-xl overflow-hidden border border-[#003B24]/20 bg-[#062619] touch-none select-none">
        <canvas
          ref={canvasRef}
          width={480}
          height={360}
          onMouseMove={(e) => movePaddlePointer(e.clientX)}
          onTouchStart={(e) => {
            if (e.touches[0]) movePaddlePointer(e.touches[0].clientX);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) movePaddlePointer(e.touches[0].clientX);
          }}
          className="w-full h-full block"
        />
        {phase !== 'PLAYING' ? (
          <div className="absolute inset-0 bg-[#003B24]/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
            <h3 className="font-display text-2xl font-bold mb-2">
              {phase === 'TITLE_MENU'
                ? 'Brick Breaker'
                : won
                ? 'All Bricks Cleared!'
                : 'Game Over'}
            </h3>
            <p className="text-xs text-white/80 mb-5 max-w-xs">
              {phase === 'GAME_OVER'
                ? `Final Score: ${score}.`
                : 'Slide with mouse, finger, Left/Right buttons, or arrow keys to bounce the orb.'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm hover:bg-white transition-colors cursor-pointer"
            >
              {phase === 'GAME_OVER' ? 'Play Again' : 'Start Game'}
            </button>
          </div>
        ) : null}
      </div>

      {/* Mobile & Tablet Left/Right Paddle Controls */}
      <div className="flex items-center justify-center gap-4 select-none lg:hidden">
        <button
          type="button"
          onPointerDown={() => {
            stateRef.current.keys.left = true;
          }}
          onPointerUp={() => {
            stateRef.current.keys.left = false;
          }}
          onPointerLeave={() => {
            stateRef.current.keys.left = false;
          }}
          onPointerCancel={() => {
            stateRef.current.keys.left = false;
          }}
          aria-label="Move Paddle Left"
          className="flex-1 max-w-[160px] h-12 rounded-xl bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center gap-2 text-xs font-semibold text-[#003B24] active:bg-[#008A2E] active:text-white touch-manipulation cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Left</span>
        </button>
        <button
          type="button"
          onPointerDown={() => {
            stateRef.current.keys.right = true;
          }}
          onPointerUp={() => {
            stateRef.current.keys.right = false;
          }}
          onPointerLeave={() => {
            stateRef.current.keys.right = false;
          }}
          onPointerCancel={() => {
            stateRef.current.keys.right = false;
          }}
          aria-label="Move Paddle Right"
          className="flex-1 max-w-[160px] h-12 rounded-xl bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center gap-2 text-xs font-semibold text-[#003B24] active:bg-[#008A2E] active:text-white touch-manipulation cursor-pointer"
        >
          <span>Right</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

// 3. GENIE HOP (FLAPPY STYLE)
export function FlappyGenieGame({
  muted,
  bestScore,
  onGameStart,
  onGameEnd,
}: GameInstanceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const phaseRef = useRef<GamePhase>('TITLE_MENU');
  const startTimeRef = useRef<number>(0);

  const gameRef = useRef({
    birdY: 160,
    vel: 0,
    score: 0,
    pipes: [] as Array<{ x: number; gapY: number; passed: boolean }>,
    frame: 0,
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const g = gameRef.current;
    ctx.fillStyle = '#072E1F';
    ctx.fillRect(0, 0, 480, 360);

    // Subtle ground
    ctx.fillStyle = '#003B24';
    ctx.fillRect(0, 336, 480, 24);

    // Pipes
    const gapH = 112;
    g.pipes.forEach((p) => {
      ctx.fillStyle = '#008A2E';
      ctx.fillRect(p.x, 0, 48, p.gapY);
      ctx.fillRect(p.x, p.gapY + gapH, 48, 336 - (p.gapY + gapH));
      ctx.fillStyle = '#FFD43B';
      ctx.fillRect(p.x - 3, p.gapY - 8, 54, 8);
      ctx.fillRect(p.x - 3, p.gapY + gapH, 54, 8);
    });

    // Bird (Golden Genie Orb)
    ctx.fillStyle = '#FFD43B';
    ctx.beginPath();
    ctx.arc(110, g.birdY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#003B24';
    ctx.beginPath();
    ctx.arc(115, g.birdY - 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const startGame = useCallback(() => {
    gameRef.current = {
      birdY: 160,
      vel: -4.2,
      score: 0,
      pipes: [{ x: 340, gapY: 110, passed: false }],
      frame: 0,
    };
    setScore(0);
    startTimeRef.current = Date.now();
    phaseRef.current = 'PLAYING';
    setPhase('PLAYING');
    onGameStart();
    playMoveFx(muted);
    draw();
  }, [draw, muted, onGameStart]);

  const flap = useCallback(() => {
    if (phaseRef.current === 'TITLE_MENU' || phaseRef.current === 'GAME_OVER') {
      startGame();
      return;
    }
    if (phaseRef.current === 'PLAYING') {
      gameRef.current.vel = -5.8;
      playMoveFx(muted);
    }
  }, [muted, startGame]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'PLAYING') return;
      if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flap]);

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    let rafId = 0;

    const tick = () => {
      if (phaseRef.current !== 'PLAYING') return;
      const g = gameRef.current;
      g.frame += 1;
      g.vel += 0.28;
      g.birdY += g.vel;

      if (g.frame % 95 === 0) {
        g.pipes.push({
          x: 490,
          gapY: 50 + Math.floor(Math.random() * 165),
          passed: false,
        });
      }

      const gapH = 112;
      let hit = g.birdY < 13 || g.birdY > 323;

      g.pipes.forEach((p) => {
        p.x -= 2.6;
        if (!p.passed && p.x + 48 < 110) {
          p.passed = true;
          g.score += 10;
          setScore(g.score);
          playScoreFx(muted);
        }
        if (
          110 + 11 > p.x &&
          110 - 11 < p.x + 48 &&
          (g.birdY - 11 < p.gapY || g.birdY + 11 > p.gapY + gapH)
        ) {
          hit = true;
        }
      });

      g.pipes = g.pipes.filter((p) => p.x > -60);

      if (hit) {
        phaseRef.current = 'GAME_OVER';
        setPhase('GAME_OVER');
        playGameOverFx(muted);
        const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        onGameEnd(g.score, dur, true);
        draw();
        return;
      }

      draw();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [draw, muted, onGameEnd, phase]);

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
          onClick={startGame}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{phase === 'TITLE_MENU' ? 'Start Game' : 'Restart'}</span>
        </button>
      </div>

      <div
        onPointerDown={() => {
          if (phaseRef.current === 'PLAYING') {
            flap();
          }
        }}
        className="relative mx-auto w-full max-w-[520px] aspect-[4/3] rounded-xl overflow-hidden border border-[#003B24]/20 bg-[#072E1F] cursor-pointer select-none touch-none"
      >
        <canvas ref={canvasRef} width={480} height={360} className="w-full h-full block" />
        {phase !== 'PLAYING' ? (
          <div className="absolute inset-0 bg-[#003B24]/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
            <h3 className="font-display text-2xl font-bold mb-2">
              {phase === 'TITLE_MENU' ? 'Genie Hop' : 'Game Over'}
            </h3>
            <p className="text-xs text-white/80 mb-5 max-w-xs">
              {phase === 'GAME_OVER'
                ? `Final Score: ${score}. Tap or press Space to try again.`
                : 'Tap anywhere or press Space / Up Arrow to glide past every pillar.'}
            </p>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                startGame();
              }}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm hover:bg-white transition-colors cursor-pointer"
            >
              {phase === 'GAME_OVER' ? 'Play Again' : 'Start Game'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// 4. SPACE DEFENDER (SPACE SHOOTER)
export function SpaceShooterGame({
  muted,
  bestScore,
  onGameStart,
  onGameEnd,
}: GameInstanceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const phaseRef = useRef<GamePhase>('TITLE_MENU');
  const startTimeRef = useRef<number>(0);

  const ref = useRef({
    shipX: 240,
    score: 0,
    lives: 3,
    frame: 0,
    bullets: [] as Array<{ x: number; y: number }>,
    enemies: [] as Array<{ x: number; y: number; speed: number; radius: number }>,
    keys: { left: false, right: false },
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = ref.current;

    ctx.fillStyle = '#041C12';
    ctx.fillRect(0, 0, 480, 360);

    // Subtle stars
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 20; i += 1) {
      const sx = (i * 73 + 29) % 480;
      const sy = ((i * 53 + s.frame) % 360);
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Ship
    ctx.fillStyle = '#FFD43B';
    ctx.beginPath();
    ctx.moveTo(s.shipX, 312);
    ctx.lineTo(s.shipX - 18, 344);
    ctx.lineTo(s.shipX + 18, 344);
    ctx.closePath();
    ctx.fill();

    // Bullets
    ctx.fillStyle = '#4ADE80';
    s.bullets.forEach((b) => {
      ctx.fillRect(b.x - 2, b.y - 8, 4, 12);
    });

    // Enemies
    s.enemies.forEach((en) => {
      ctx.fillStyle = '#008A2E';
      ctx.beginPath();
      ctx.arc(en.x, en.y, en.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#EAF7E8';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }, []);

  const startGame = useCallback(() => {
    ref.current = {
      shipX: 240,
      score: 0,
      lives: 3,
      frame: 0,
      bullets: [],
      enemies: [],
      keys: { left: false, right: false },
    };
    setScore(0);
    setLives(3);
    startTimeRef.current = Date.now();
    phaseRef.current = 'PLAYING';
    setPhase('PLAYING');
    onGameStart();
    draw();
  }, [draw, onGameStart]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        ref.current.keys.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        ref.current.keys.right = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        ref.current.keys.left = false;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        ref.current.keys.right = false;
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    let rafId = 0;

    const tick = () => {
      if (phaseRef.current !== 'PLAYING') return;
      const s = ref.current;
      s.frame += 1;

      if (s.keys.left) s.shipX = Math.max(24, s.shipX - 5.2);
      if (s.keys.right) s.shipX = Math.min(456, s.shipX + 5.2);

      // Auto-fire crisp pulse every 14 frames
      if (s.frame % 14 === 0) {
        s.bullets.push({ x: s.shipX, y: 310 });
      }

      // Spawn enemies
      const spawnEvery = Math.max(22, 46 - Math.floor(s.score / 100) * 3);
      if (s.frame % spawnEvery === 0) {
        s.enemies.push({
          x: 24 + Math.random() * 432,
          y: -16,
          speed: 1.7 + Math.min(2.4, s.score / 250),
          radius: 14,
        });
      }

      s.bullets.forEach((b) => {
        b.y -= 7;
      });
      s.bullets = s.bullets.filter((b) => b.y > -12);

      for (let ei = s.enemies.length - 1; ei >= 0; ei -= 1) {
        const en = s.enemies[ei];
        en.y += en.speed;

        // Check bullet hit
        let destroyed = false;
        for (let bi = s.bullets.length - 1; bi >= 0; bi -= 1) {
          const b = s.bullets[bi];
          const dist = Math.hypot(b.x - en.x, b.y - en.y);
          if (dist < en.radius + 5) {
            s.bullets.splice(bi, 1);
            s.enemies.splice(ei, 1);
            s.score += 10;
            setScore(s.score);
            playScoreFx(muted);
            destroyed = true;
            break;
          }
        }
        if (destroyed) continue;

        // Check breach or ship collision
        const hitShip = Math.hypot(s.shipX - en.x, 330 - en.y) < en.radius + 15;
        if (hitShip || en.y > 362) {
          s.enemies.splice(ei, 1);
          s.lives -= 1;
          setLives(s.lives);
          playMoveFx(muted);
          if (s.lives <= 0) {
            phaseRef.current = 'GAME_OVER';
            setPhase('GAME_OVER');
            playGameOverFx(muted);
            const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
            onGameEnd(s.score, dur, true);
            draw();
            return;
          }
        }
      }

      draw();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [draw, muted, onGameEnd, phase]);

  const moveShipPointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas || phaseRef.current !== 'PLAYING') return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 480;
    ref.current.shipX = Math.max(24, Math.min(456, x));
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
            <span className="text-xs text-[#003B24]/65 block">Shields</span>
            <span className="font-mono-num font-bold text-lg text-[#003B24]">{lives}</span>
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
          <span>{phase === 'TITLE_MENU' ? 'Start Game' : 'Restart'}</span>
        </button>
      </div>

      <div className="relative mx-auto w-full max-w-[520px] aspect-[4/3] rounded-xl overflow-hidden border border-[#003B24]/20 bg-[#041C12] touch-none select-none">
        <canvas
          ref={canvasRef}
          width={480}
          height={360}
          onMouseMove={(e) => moveShipPointer(e.clientX)}
          onTouchStart={(e) => {
            if (e.touches[0]) moveShipPointer(e.touches[0].clientX);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) moveShipPointer(e.touches[0].clientX);
          }}
          className="w-full h-full block"
        />
        {phase !== 'PLAYING' ? (
          <div className="absolute inset-0 bg-[#003B24]/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
            <h3 className="font-display text-2xl font-bold mb-2">
              {phase === 'TITLE_MENU' ? 'Space Defender' : 'Mission Over'}
            </h3>
            <p className="text-xs text-white/80 mb-5 max-w-xs">
              {phase === 'GAME_OVER'
                ? `Final Score: ${score}.`
                : 'Move your starfighter with Arrow Keys, mouse, touch drag, or Left/Right buttons.'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-5 py-2.5 rounded-lg bg-[#FFD43B] text-[#003B24] font-semibold text-sm hover:bg-white transition-colors cursor-pointer"
            >
              {phase === 'GAME_OVER' ? 'Play Again' : 'Launch Mission'}
            </button>
          </div>
        ) : null}
      </div>

      {/* Mobile & Tablet Left/Right Ship Controls */}
      <div className="flex items-center justify-center gap-4 select-none lg:hidden">
        <button
          type="button"
          onPointerDown={() => {
            ref.current.keys.left = true;
          }}
          onPointerUp={() => {
            ref.current.keys.left = false;
          }}
          onPointerLeave={() => {
            ref.current.keys.left = false;
          }}
          onPointerCancel={() => {
            ref.current.keys.left = false;
          }}
          aria-label="Steer Left"
          className="flex-1 max-w-[160px] h-12 rounded-xl bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center gap-2 text-xs font-semibold text-[#003B24] active:bg-[#008A2E] active:text-white touch-manipulation cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Left</span>
        </button>
        <button
          type="button"
          onPointerDown={() => {
            ref.current.keys.right = true;
          }}
          onPointerUp={() => {
            ref.current.keys.right = false;
          }}
          onPointerLeave={() => {
            ref.current.keys.right = false;
          }}
          onPointerCancel={() => {
            ref.current.keys.right = false;
          }}
          aria-label="Steer Right"
          className="flex-1 max-w-[160px] h-12 rounded-xl bg-[#EAF7E8] border border-[#003B24]/15 flex items-center justify-center gap-2 text-xs font-semibold text-[#003B24] active:bg-[#008A2E] active:text-white touch-manipulation cursor-pointer"
        >
          <span>Right</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
