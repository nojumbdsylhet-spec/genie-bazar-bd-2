import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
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

interface Dino {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  size: number;
  kind: 'raptor' | 'trike' | 'trex';
}

interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Gem {
  x: number;
  y: number;
  val: number;
}

export function DinoSurvivorGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [status, setStatus] = useState<'idle' | 'playing' | 'over'>('idle');
  const [score, setScore] = useState(0);
  const [hp, setHp] = useState(100);
  const [level, setLevel] = useState(1);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const stateRef = useRef<{
    px: number;
    py: number;
    hp: number;
    maxHp: number;
    xp: number;
    nextXp: number;
    level: number;
    score: number;
    fireCooldown: number;
    fireRate: number;
    multiShot: number;
    spawnTimer: number;
    invulnFrames: number;
    startTime: number;
    dinos: Dino[];
    bolts: Bolt[];
    gems: Gem[];
    keys: { up: boolean; down: boolean; left: boolean; right: boolean };
  }>({
    px: 340,
    py: 210,
    hp: 100,
    maxHp: 100,
    xp: 0,
    nextXp: 40,
    level: 1,
    score: 0,
    fireCooldown: 0,
    fireRate: 18,
    multiShot: 1,
    spawnTimer: 40,
    invulnFrames: 0,
    startTime: 0,
    dinos: [],
    bolts: [],
    gems: [],
    keys: { up: false, down: false, left: false, right: false },
  });

  const spawnDino = (lvl: number): Dino => {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * 680;
      y = -20;
    } else if (edge === 1) {
      x = 700;
      y = Math.random() * 420;
    } else if (edge === 2) {
      x = Math.random() * 680;
      y = 440;
    } else {
      x = -20;
      y = Math.random() * 420;
    }

    const roll = Math.random();
    if (lvl >= 3 && roll < 0.14) {
      return { x, y, hp: 5 + lvl, maxHp: 5 + lvl, speed: 1.05, size: 19, kind: 'trex' };
    }
    if (lvl >= 2 && roll < 0.38) {
      return { x, y, hp: 3 + Math.floor(lvl / 2), maxHp: 3 + Math.floor(lvl / 2), speed: 1.35, size: 15, kind: 'trike' };
    }
    return { x, y, hp: 1 + Math.floor(lvl / 3), maxHp: 1 + Math.floor(lvl / 3), speed: 1.7 + Math.min(0.9, lvl * 0.08), size: 12, kind: 'raptor' };
  };

  const resetArena = useCallback(() => {
    stateRef.current = {
      px: 340,
      py: 210,
      hp: 100,
      maxHp: 100,
      xp: 0,
      nextXp: 40,
      level: 1,
      score: 0,
      fireCooldown: 0,
      fireRate: 18,
      multiShot: 1,
      spawnTimer: 25,
      invulnFrames: 0,
      startTime: Date.now(),
      dinos: [spawnDino(1), spawnDino(1)],
      bolts: [],
      gems: [],
      keys: { up: false, down: false, left: false, right: false },
    };
    setScore(0);
    setHp(100);
    setLevel(1);
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (locked && status === 'playing') {
      stopLoop();
      setStatus('idle');
    }
  }, [locked, status, stopLoop]);

  const startGame = () => {
    if (lockedRef.current) return;
    resetArena();
    setStatus('playing');
    playMoveFx(mutedRef.current);
    onGameStart();
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
      if (k === 'arrowup' || k === 'w') stateRef.current.keys.up = true;
      if (k === 'arrowdown' || k === 's') stateRef.current.keys.down = true;
      if (k === 'arrowleft' || k === 'a') stateRef.current.keys.left = true;
      if (k === 'arrowright' || k === 'd') stateRef.current.keys.right = true;
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') stateRef.current.keys.up = false;
      if (k === 'arrowdown' || k === 's') stateRef.current.keys.down = false;
      if (k === 'arrowleft' || k === 'a') stateRef.current.keys.left = false;
      if (k === 'arrowright' || k === 'd') stateRef.current.keys.right = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawScene = () => {
      const st = stateRef.current;
      const nowTick = Date.now() * 0.004;

      // Volcanic canyon dusk gradient with warm caldera glow
      const bg = ctx.createRadialGradient(340, 210, 40, 340, 210, 460);
      bg.addColorStop(0, '#5C2C14');
      bg.addColorStop(0.55, '#34170B');
      bg.addColorStop(1, '#1A0B06');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle magma fissure glow along canyon floor corners
      const lavaGlow = ctx.createRadialGradient(60, 390, 10, 60, 390, 160);
      lavaGlow.addColorStop(0, 'rgba(249, 115, 22, 0.25)');
      lavaGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = lavaGlow;
      ctx.fillRect(0, 230, 260, 190);
      const lavaGlow2 = ctx.createRadialGradient(630, 40, 10, 630, 40, 150);
      lavaGlow2.addColorStop(0, 'rgba(239, 68, 68, 0.22)');
      lavaGlow2.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = lavaGlow2;
      ctx.fillRect(460, 0, 220, 200);

      // Prehistoric stone flagstones
      ctx.strokeStyle = 'rgba(251,146,60,0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 44) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 44) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Scattered canyon pebbles (deterministic pattern)
      ctx.fillStyle = 'rgba(255, 214, 170, 0.08)';
      for (let i = 0; i < 24; i++) {
        const rx = ((i * 173) % 640) + 20;
        const ry = ((i * 97) % 380) + 20;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 4 + (i % 5), 2.5 + (i % 3), (i * 0.7) % Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      // XP Gems (pulsing fossil crystals with soft halo)
      for (const gem of st.gems) {
        const pulse = 1 + Math.sin(nowTick * 2 + gem.x) * 0.12;
        ctx.save();
        ctx.translate(gem.x, gem.y);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(5.5, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-5.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(2.5, -1);
        ctx.lineTo(0, 1.5);
        ctx.lineTo(-2.5, -1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Plasma Bolts with luminous trail
      for (const b of st.bolts) {
        const ang = Math.atan2(b.vy, b.vx);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(ang);
        const trail = ctx.createLinearGradient(-16, 0, 5, 0);
        trail.addColorStop(0, 'rgba(249,115,22,0)');
        trail.addColorStop(1, 'rgba(254,215,170,0.95)');
        ctx.fillStyle = trail;
        ctx.beginPath();
        ctx.roundRect(-16, -2.5, 20, 5, 3);
        ctx.fill();
        ctx.fillStyle = '#FFF7ED';
        ctx.beginPath();
        ctx.arc(2, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Detailed Dinosaur Silhouettes with contact shadows
      for (const d of st.dinos) {
        const facing = Math.atan2(st.py - d.y, st.px - d.x);
        const step = Math.sin(nowTick * 3 + d.x * 0.08) * 2;
        ctx.save();
        ctx.translate(d.x, d.y);

        // Contact shadow
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(0, d.size * 0.72, d.size * 1.05, d.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.rotate(facing);
        if (d.kind === 'trex') {
          // Tail
          ctx.fillStyle = '#991B1B';
          ctx.beginPath();
          ctx.moveTo(-8, -6);
          ctx.lineTo(-d.size * 1.55, step);
          ctx.lineTo(-8, 6);
          ctx.closePath();
          ctx.fill();
          // Heavy body
          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.ellipse(0, 0, d.size * 1.05, d.size * 0.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#450A0A';
          ctx.lineWidth = 2;
          ctx.stroke();
          // Dorsal stripes
          ctx.fillStyle = '#7F1D1D';
          ctx.fillRect(-10, -5, 5, 10);
          ctx.fillRect(-2, -6, 5, 12);
          // Fierce jaw
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.roundRect(d.size * 0.4, -7, 13, 14, 4);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(d.size * 0.8, -4, 2.2, 0, Math.PI * 2);
          ctx.arc(d.size * 0.8, 4, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (d.kind === 'trike') {
          // Armored frill
          ctx.fillStyle = '#C2410C';
          ctx.beginPath();
          ctx.ellipse(4, 0, d.size * 0.85, d.size * 1.05, 0, 0, Math.PI * 2);
          ctx.fill();
          // Horns
          ctx.strokeStyle = '#FEF3C7';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(8, -6);
          ctx.lineTo(18, -9);
          ctx.moveTo(8, 6);
          ctx.lineTo(18, 9);
          ctx.stroke();
          // Body
          ctx.fillStyle = '#F97316';
          ctx.beginPath();
          ctx.ellipse(-2, 0, d.size * 0.95, d.size * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#431407';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(7, -3.5, 2, 0, Math.PI * 2);
          ctx.arc(7, 3.5, 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Sleek Raptor
          ctx.fillStyle = '#4D7C0F';
          ctx.beginPath();
          ctx.moveTo(-5, -4);
          ctx.lineTo(-d.size * 1.45, step);
          ctx.lineTo(-5, 4);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#84CC16';
          ctx.beginPath();
          ctx.ellipse(0, 0, d.size * 1.05, d.size * 0.68, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#1A2E05';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          // Glowing eye slits
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(5.5, -3.2, 2, 0, Math.PI * 2);
          ctx.arc(5.5, 3.2, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Compact HP bar on damaged larger dinos
        if (d.hp < d.maxHp) {
          const bw = d.size * 1.7;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.fillRect(-bw / 2, -d.size - 10, bw, 4);
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(-bw / 2, -d.size - 10, bw * Math.max(0, d.hp / d.maxHp), 4);
        }
        ctx.restore();
      }

      // Survivor Ranger with shadow, visor & shield pulse
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(st.px, st.py + 12, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      if (st.invulnFrames % 6 < 4) {
        const aura = ctx.createRadialGradient(st.px, st.py, 8, st.px, st.py, 22);
        aura.addColorStop(0, 'rgba(249,115,22,0.35)');
        aura.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(st.px, st.py, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(st.px, st.py, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F97316';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Visor band
        ctx.fillStyle = '#0EA5E9';
        ctx.beginPath();
        ctx.roundRect(st.px - 7, st.py - 5, 14, 5.5, 3);
        ctx.fill();
      }

      // Subtle in-canvas XP progress strip along bottom edge
      const xpRatio = Math.min(1, st.xp / Math.max(1, st.nextXp));
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, canvas.height - 6, canvas.width, 6);
      const xpGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
      xpGrad.addColorStop(0, '#0EA5E9');
      xpGrad.addColorStop(1, '#38BDF8');
      ctx.fillStyle = xpGrad;
      ctx.fillRect(0, canvas.height - 6, canvas.width * xpRatio, 6);
    };

    if (status !== 'playing') {
      drawScene();
      return;
    }

    const tick = () => {
      if (lockedRef.current) return;
      const st = stateRef.current;

      // Player movement
      let dx = 0;
      let dy = 0;
      if (st.keys.left) dx -= 1;
      if (st.keys.right) dx += 1;
      if (st.keys.up) dy -= 1;
      if (st.keys.down) dy += 1;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        const spd = 3.1 + Math.min(1.2, (st.level - 1) * 0.15);
        st.px = Math.max(18, Math.min(canvas.width - 18, st.px + (dx / len) * spd));
        st.py = Math.max(18, Math.min(canvas.height - 18, st.py + (dy / len) * spd));
      }

      if (st.invulnFrames > 0) st.invulnFrames -= 1;

      // Auto-fire at nearest dino
      st.fireCooldown -= 1;
      if (st.fireCooldown <= 0 && st.dinos.length > 0) {
        let nearest = st.dinos[0];
        let bestDist = Math.hypot(nearest.x - st.px, nearest.y - st.py);
        for (let i = 1; i < st.dinos.length; i++) {
          const dist = Math.hypot(st.dinos[i].x - st.px, st.dinos[i].y - st.py);
          if (dist < bestDist) {
            bestDist = dist;
            nearest = st.dinos[i];
          }
        }
        const baseAngle = Math.atan2(nearest.y - st.py, nearest.x - st.px);
        const shots = st.multiShot;
        for (let s = 0; s < shots; s++) {
          const spread = shots === 1 ? 0 : (s - (shots - 1) / 2) * 0.22;
          const a = baseAngle + spread;
          st.bolts.push({
            x: st.px,
            y: st.py,
            vx: Math.cos(a) * 6.5,
            vy: Math.sin(a) * 6.5,
          });
        }
        st.fireCooldown = st.fireRate;
      }

      // Update bolts
      for (let i = st.bolts.length - 1; i >= 0; i--) {
        const b = st.bolts[i];
        b.x += b.vx;
        b.y += b.vy;
        if (b.x < -10 || b.x > canvas.width + 10 || b.y < -10 || b.y > canvas.height + 10) {
          st.bolts.splice(i, 1);
          continue;
        }
        for (let j = st.dinos.length - 1; j >= 0; j--) {
          const d = st.dinos[j];
          if (Math.hypot(b.x - d.x, b.y - d.y) < d.size + 4) {
            d.hp -= 1;
            st.bolts.splice(i, 1);
            if (d.hp <= 0) {
              st.gems.push({
                x: d.x,
                y: d.y,
                val: d.kind === 'trex' ? 20 : d.kind === 'trike' ? 12 : 8,
              });
              st.score += d.kind === 'trex' ? 40 : d.kind === 'trike' ? 20 : 10;
              setScore(st.score);
              st.dinos.splice(j, 1);
            }
            break;
          }
        }
      }

      // Collect XP gems
      for (let i = st.gems.length - 1; i >= 0; i--) {
        const g = st.gems[i];
        const dist = Math.hypot(g.x - st.px, g.y - st.py);
        if (dist < 65) {
          g.x += ((st.px - g.x) / Math.max(1, dist)) * 3.8;
          g.y += ((st.py - g.y) / Math.max(1, dist)) * 3.8;
        }
        if (dist < 18) {
          st.xp += g.val;
          st.score += 5;
          setScore(st.score);
          st.gems.splice(i, 1);
          playScoreFx(mutedRef.current);

          if (st.xp >= st.nextXp) {
            st.xp -= st.nextXp;
            st.nextXp = Math.round(st.nextXp * 1.35);
            st.level += 1;
            st.fireRate = Math.max(7, st.fireRate - 2);
            if (st.level % 2 === 0 && st.multiShot < 4) {
              st.multiShot += 1;
            }
            st.hp = Math.min(st.maxHp, st.hp + 20);
            setHp(st.hp);
            setLevel(st.level);
            playWinFx(mutedRef.current);
          }
        }
      }

      // Spawn dinosaurs
      st.spawnTimer -= 1;
      if (st.spawnTimer <= 0) {
        st.dinos.push(spawnDino(st.level));
        st.spawnTimer = Math.max(16, 48 - st.level * 4);
      }

      // Move dinosaurs & hit player
      for (const d of st.dinos) {
        const a = Math.atan2(st.py - d.y, st.px - d.x);
        d.x += Math.cos(a) * d.speed;
        d.y += Math.sin(a) * d.speed;

        if (
          st.invulnFrames === 0 &&
          Math.hypot(st.px - d.x, st.py - d.y) < d.size + 11
        ) {
          st.hp = Math.max(0, st.hp - (d.kind === 'trex' ? 25 : 15));
          st.invulnFrames = 32;
          setHp(st.hp);
          playGameOverFx(mutedRef.current);
          if (st.hp <= 0) {
            setStatus('over');
            const dur = Math.max(1, Math.round((Date.now() - st.startTime) / 1000));
            onGameEnd(st.score, dur, true);
            drawScene();
            return;
          }
        }
      }

      drawScene();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return stopLoop;
  }, [status, onGameEnd, stopLoop]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm font-mono-num">
          <span className="px-3 py-1 rounded-lg bg-orange-500/20 border border-orange-400/35 text-orange-100 font-bold">
            Score: {score}
          </span>
          <span className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-400/35 text-amber-100">
            Level: {level}
          </span>
          <span className="px-3 py-1 rounded-lg bg-red-500/25 border border-red-400/35 text-red-100 font-semibold">
            HP: {hp}%
          </span>
          <span className="px-3 py-1 rounded-lg bg-stone-800 border border-stone-600/50 text-amber-300 font-semibold">
            Best: {Math.max(bestScore, score)}
          </span>
        </div>

        <button
          type="button"
          onClick={startGame}
          disabled={locked}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-500 text-stone-950 text-xs font-bold hover:bg-orange-400 disabled:opacity-50 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{status === 'playing' ? 'Restart' : 'Start Survival'}</span>
        </button>
      </div>

      <div className="relative flex justify-center">
        <canvas
          ref={canvasRef}
          width={680}
          height={420}
          className="w-full max-w-[680px] aspect-[17/10] rounded-xl border-2 border-orange-500/35 shadow-lg bg-[#23100A]"
        />

        {status !== 'playing' && !locked ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#1A0B06]/78 backdrop-blur-sm rounded-xl p-4">
            <div className="max-w-sm w-full rounded-2xl border border-orange-400/30 bg-[#2C140B]/92 p-5 sm:p-6 text-center text-white shadow-2xl gb-game-pop">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/35 text-[10px] font-bold uppercase tracking-widest text-orange-300 mb-2">
                {status === 'over' ? 'Wave Ended' : 'Prehistoric Survival'}
              </span>
              <p className="font-display text-2xl font-bold text-orange-200 mb-1.5">
                {status === 'over' ? 'Overrun by Dinosaurs!' : 'Dino Survivor'}
              </p>
              <p className="text-xs sm:text-sm text-stone-200/90 mb-5 leading-relaxed">
                {status === 'over'
                  ? `Final Score: ${score.toLocaleString()} · Reached Level ${level} · Best: ${Math.max(bestScore, score).toLocaleString()}`
                  : 'Move around to dodge Raptors, Trikes & T-Rex waves. Your blaster auto-fires—collect glowing cyan fossil gems to unlock multi-shot!'}
              </p>
              <button
                type="button"
                onClick={startGame}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 text-stone-950 font-bold text-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-lg shadow-orange-950/50"
              >
                {status === 'over' ? 'Survive Again' : 'Start Wave 1'}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Touch Directional Pad */}
      <div className="flex flex-col items-center gap-1.5 select-none">
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.up = true)}
          onPointerUp={() => (stateRef.current.keys.up = false)}
          onPointerLeave={() => (stateRef.current.keys.up = false)}
          className="w-12 h-10 rounded-lg bg-stone-700 text-orange-200 flex items-center justify-center active:bg-orange-500 active:text-stone-950 cursor-pointer"
          aria-label="Move Up"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onPointerDown={() => (stateRef.current.keys.left = true)}
            onPointerUp={() => (stateRef.current.keys.left = false)}
            onPointerLeave={() => (stateRef.current.keys.left = false)}
            className="w-12 h-10 rounded-lg bg-stone-700 text-orange-200 flex items-center justify-center active:bg-orange-500 active:text-stone-950 cursor-pointer"
            aria-label="Move Left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => (stateRef.current.keys.down = true)}
            onPointerUp={() => (stateRef.current.keys.down = false)}
            onPointerLeave={() => (stateRef.current.keys.down = false)}
            className="w-12 h-10 rounded-lg bg-stone-700 text-orange-200 flex items-center justify-center active:bg-orange-500 active:text-stone-950 cursor-pointer"
            aria-label="Move Down"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => (stateRef.current.keys.right = true)}
            onPointerUp={() => (stateRef.current.keys.right = false)}
            onPointerLeave={() => (stateRef.current.keys.right = false)}
            className="w-12 h-10 rounded-lg bg-stone-700 text-orange-200 flex items-center justify-center active:bg-orange-500 active:text-stone-950 cursor-pointer"
            aria-label="Move Right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
