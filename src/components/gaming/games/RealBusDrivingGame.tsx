import { ArrowLeft, ArrowRight, Gauge, RotateCcw } from 'lucide-react';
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

interface TrafficCar {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  bodyColor: string;
  accentColor: string;
  kind: 'sedan' | 'suv' | 'van';
}

interface BusStop {
  y: number;
  boarded: boolean;
  passengers: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  life: number;
}

const ROAD_LEFT = 128;
const ROAD_RIGHT = 512;
const LANES = [176, 272, 368, 464];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function RealBusDrivingGame({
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
  const [passengers, setPassengers] = useState(0);
  const [health, setHealth] = useState(3);
  const [timeLeft, setTimeLeft] = useState(60);
  const [speedKmh, setSpeedKmh] = useState(45);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const stateRef = useRef<{
    busX: number;
    busY: number;
    tilt: number;
    speed: number;
    scroll: number;
    score: number;
    passengers: number;
    health: number;
    invulnFrames: number;
    timeLeftMs: number;
    lastTick: number;
    startTime: number;
    traffic: TrafficCar[];
    stop: BusStop;
    popups: FloatingText[];
    keys: { left: boolean; right: boolean; up: boolean; down: boolean };
  }>({
    busX: 368,
    busY: 320,
    tilt: 0,
    speed: 3.8,
    scroll: 0,
    score: 0,
    passengers: 0,
    health: 3,
    invulnFrames: 0,
    timeLeftMs: 60000,
    lastTick: 0,
    startTime: 0,
    traffic: [],
    stop: { y: -240, boarded: false, passengers: 3 },
    popups: [],
    keys: { left: false, right: false, up: false, down: false },
  });

  const spawnTraffic = (y: number): TrafficCar => {
    const laneX = LANES[Math.floor(Math.random() * LANES.length)];
    const palettes = [
      { body: '#38BDF8', accent: '#0284C7', kind: 'sedan' as const },
      { body: '#F43F5E', accent: '#BE123C', kind: 'sedan' as const },
      { body: '#A855F7', accent: '#7E22CE', kind: 'suv' as const },
      { body: '#FBBF24', accent: '#D97706', kind: 'van' as const },
      { body: '#F8FAFC', accent: '#94A3B8', kind: 'suv' as const },
    ];
    const pick = palettes[Math.floor(Math.random() * palettes.length)];
    return {
      x: laneX,
      y,
      w: pick.kind === 'van' ? 38 : pick.kind === 'suv' ? 34 : 30,
      h: pick.kind === 'van' ? 74 : pick.kind === 'suv' ? 58 : 50,
      speed: 1.5 + Math.random() * 1.9,
      bodyColor: pick.body,
      accentColor: pick.accent,
      kind: pick.kind,
    };
  };

  const resetGame = useCallback(() => {
    const now = Date.now();
    stateRef.current = {
      busX: 368,
      busY: 320,
      tilt: 0,
      speed: 3.8,
      scroll: 0,
      score: 0,
      passengers: 0,
      health: 3,
      invulnFrames: 0,
      timeLeftMs: 60000,
      lastTick: now,
      startTime: now,
      traffic: [
        spawnTraffic(-90),
        spawnTraffic(-260),
        spawnTraffic(-440),
      ],
      stop: { y: -300, boarded: false, passengers: 3 },
      popups: [],
      keys: { left: false, right: false, up: false, down: false },
    };
    setScore(0);
    setPassengers(0);
    setHealth(3);
    setTimeLeft(60);
    setSpeedKmh(48);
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
    resetGame();
    setStatus('playing');
    playMoveFx(mutedRef.current);
    onGameStart();
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) {
        e.preventDefault();
      }
      if (k === 'arrowleft' || k === 'a') stateRef.current.keys.left = true;
      if (k === 'arrowright' || k === 'd') stateRef.current.keys.right = true;
      if (k === 'arrowup' || k === 'w') stateRef.current.keys.up = true;
      if (k === 'arrowdown' || k === 's') stateRef.current.keys.down = true;
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') stateRef.current.keys.left = false;
      if (k === 'arrowright' || k === 'd') stateRef.current.keys.right = false;
      if (k === 'arrowup' || k === 'w') stateRef.current.keys.up = false;
      if (k === 'arrowdown' || k === 's') stateRef.current.keys.down = false;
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

    const renderScene = () => {
      const st = stateRef.current;

      // Left & right sunlit valley grass + paved highway shoulders
      const grassGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
      grassGrad.addColorStop(0, '#4B7F52');
      grassGrad.addColorStop(0.2, '#65A30D');
      grassGrad.addColorStop(0.8, '#65A30D');
      grassGrad.addColorStop(1, '#4B7F52');
      ctx.fillStyle = grassGrad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Paved sidewalks beside road with crisp red/white curb blocks
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(ROAD_LEFT - 18, 0, 18, canvas.height);
      ctx.fillRect(ROAD_RIGHT, 0, 22, canvas.height);
      const curbOffset = st.scroll % 44;
      for (let y = -44 + curbOffset; y < canvas.height + 44; y += 44) {
        ctx.fillStyle = '#E11D48';
        ctx.fillRect(ROAD_LEFT - 5, y, 5, 22);
        ctx.fillRect(ROAD_RIGHT, y, 5, 22);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(ROAD_LEFT - 5, y + 22, 5, 22);
        ctx.fillRect(ROAD_RIGHT, y + 22, 5, 22);
      }

      // Scrolling city trees & streetlamps on left & right shoulders
      const propOffset = st.scroll % 110;
      for (let y = -110 + propOffset; y < canvas.height + 110; y += 110) {
        // Left tree
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.arc(58, y + 6, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#16A34A';
        ctx.beginPath();
        ctx.arc(54, y, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.arc(49, y - 5, 11, 0, Math.PI * 2);
        ctx.fill();

        // Warm streetlamp pole + halo
        ctx.fillStyle = '#475569';
        ctx.fillRect(ROAD_LEFT - 14, y - 2, 10, 4);
        ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
        ctx.beginPath();
        ctx.arc(ROAD_LEFT - 2, y, 16, 0, Math.PI * 2);
        ctx.fill();

        // Right rooftop / modern kiosk block
        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        drawRoundedRect(ctx, ROAD_RIGHT + 46, y - 16, 62, 46, 6);
        ctx.fill();
        ctx.fillStyle = '#1E293B';
        drawRoundedRect(ctx, ROAD_RIGHT + 42, y - 20, 62, 46, 6);
        ctx.fill();
        ctx.fillStyle = '#334155';
        drawRoundedRect(ctx, ROAD_RIGHT + 48, y - 14, 50, 34, 4);
        ctx.fill();
      }

      // Smooth asphalt boulevard with subtle wet sheen
      const roadGrad = ctx.createLinearGradient(ROAD_LEFT, 0, ROAD_RIGHT, 0);
      roadGrad.addColorStop(0, '#172033');
      roadGrad.addColorStop(0.5, '#2A3A52');
      roadGrad.addColorStop(1, '#172033');
      ctx.fillStyle = roadGrad;
      ctx.fillRect(ROAD_LEFT, 0, ROAD_RIGHT - ROAD_LEFT, canvas.height);

      // Periodic highway crosswalk markings
      const crossOffset = st.scroll % 380;
      for (let y = -380 + crossOffset; y < canvas.height + 40; y += 380) {
        ctx.fillStyle = 'rgba(248, 250, 252, 0.22)';
        for (let x = ROAD_LEFT + 18; x < ROAD_RIGHT - 24; x += 26) {
          ctx.fillRect(x, y, 14, 28);
        }
      }

      // Solid amber shoulder markings
      ctx.fillStyle = '#FFD43B';
      ctx.fillRect(ROAD_LEFT + 6, 0, 3, canvas.height);
      ctx.fillRect(ROAD_RIGHT - 9, 0, 3, canvas.height);

      // Center double-yellow divider + dashed lane lines
      ctx.fillStyle = 'rgba(255, 212, 59, 0.85)';
      ctx.fillRect(317, 0, 2.5, canvas.height);
      ctx.fillRect(322, 0, 2.5, canvas.height);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      const dashOffset = st.scroll % 52;
      for (const lx of [224, 416]) {
        for (let y = -52 + dashOffset; y < canvas.height + 52; y += 52) {
          ctx.fillRect(lx - 2, y, 4, 26);
        }
      }

      // Illuminated Bus Stop Bay + Glass Canopy Shelter
      const stop = st.stop;
      ctx.fillStyle = stop.boarded
        ? 'rgba(74, 222, 128, 0.22)'
        : 'rgba(255, 212, 59, 0.25)';
      drawRoundedRect(ctx, ROAD_RIGHT - 78, stop.y, 68, 122, 6);
      ctx.fill();
      ctx.strokeStyle = stop.boarded ? '#4ADE80' : '#FFD43B';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      drawRoundedRect(ctx, ROAD_RIGHT - 78, stop.y, 68, 122, 6);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bus shelter roof on sidewalk (modern sky-blue transit canopy)
      ctx.fillStyle = '#0284C7';
      drawRoundedRect(ctx, ROAD_RIGHT + 6, stop.y + 10, 26, 86, 5);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(ROAD_RIGHT + 6, stop.y + 10, 5, 86);

      ctx.fillStyle = '#0F172A';
      drawRoundedRect(ctx, ROAD_RIGHT + 36, stop.y + 14, 78, 24, 6);
      ctx.fill();
      ctx.fillStyle = stop.boarded ? '#4ADE80' : '#FFD43B';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(
        stop.boarded ? 'ALL ABOARD!' : 'BUS STOP',
        ROAD_RIGHT + 44,
        stop.y + 30
      );

      if (!stop.boarded) {
        for (let p = 0; p < stop.passengers; p++) {
          const px = ROAD_RIGHT + 46 + p * 16;
          const py = stop.y + 58;
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(px, py + 7, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FDE68A';
          ctx.beginPath();
          ctx.arc(px, py, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Detailed Rounded Traffic Cars
      for (const car of st.traffic) {
        const left = car.x - car.w / 2;
        const top = car.y - car.h / 2;

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        drawRoundedRect(ctx, left + 3, top + 4, car.w, car.h, 8);
        ctx.fill();

        // Car body
        ctx.fillStyle = car.bodyColor;
        drawRoundedRect(ctx, left, top, car.w, car.h, 8);
        ctx.fill();

        // Roof & windshields
        ctx.fillStyle = car.accentColor;
        drawRoundedRect(ctx, left + 4, top + 14, car.w - 8, car.h - 28, 5);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        drawRoundedRect(ctx, left + 4, top + 7, car.w - 8, 10, 3);
        ctx.fill();
        drawRoundedRect(ctx, left + 5, top + car.h - 14, car.w - 10, 7, 2);
        ctx.fill();

        // Headlights & Taillights
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(left + 3, top + 1, 6, 3);
        ctx.fillRect(left + car.w - 9, top + 1, 6, 3);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(left + 3, top + car.h - 3, 6, 3);
        ctx.fillRect(left + car.w - 9, top + car.h - 3, 6, 3);
      }

      // Luxury GENIE BAZAR Coach Bus
      if (st.invulnFrames % 6 < 4) {
        ctx.save();
        ctx.translate(st.busX, st.busY);
        ctx.rotate(st.tilt);

        // Headlight beams
        const beam = ctx.createLinearGradient(0, -48, 0, -145);
        beam.addColorStop(0, 'rgba(254, 240, 138, 0.30)');
        beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(-18, -48);
        ctx.lineTo(-42, -145);
        ctx.lineTo(42, -145);
        ctx.lineTo(18, -48);
        ctx.closePath();
        ctx.fill();

        // Drop shadow
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        drawRoundedRect(ctx, -21, -44, 48, 96, 10);
        ctx.fill();

        // Side mirrors
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-27, -36, 5, 8);
        ctx.fillRect(22, -36, 5, 8);

        // Coach shell (Classic Royal Blue & Yellow Tour Coach)
        const coachGrad = ctx.createLinearGradient(-23, 0, 23, 0);
        coachGrad.addColorStop(0, '#1D4ED8');
        coachGrad.addColorStop(0.5, '#3B82F6');
        coachGrad.addColorStop(1, '#1D4ED8');
        ctx.fillStyle = coachGrad;
        drawRoundedRect(ctx, -23, -48, 46, 96, 10);
        ctx.fill();

        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, -23, -48, 46, 96, 10);
        ctx.stroke();

        // Panoramic front windshield
        ctx.fillStyle = '#0F172A';
        drawRoundedRect(ctx, -18, -43, 36, 17, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.beginPath();
        ctx.moveTo(-14, -40);
        ctx.lineTo(4, -40);
        ctx.lineTo(-4, -29);
        ctx.lineTo(-14, -29);
        ctx.closePath();
        ctx.fill();

        // Roof AC units & racing stripe
        ctx.fillStyle = '#FFD43B';
        drawRoundedRect(ctx, -5, -20, 10, 56, 3);
        ctx.fill();

        ctx.fillStyle = '#ECFDF5';
        drawRoundedRect(ctx, -13, -15, 26, 18, 4);
        ctx.fill();
        drawRoundedRect(ctx, -13, 14, 26, 18, 4);
        ctx.fill();

        // Bright LED Headlights & Brake Taillights
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(-19, -49, 9, 4);
        ctx.fillRect(10, -49, 9, 4);

        ctx.fillStyle = st.keys.down ? '#FF2E2E' : '#DC2626';
        ctx.fillRect(-19, 46, 9, 4);
        ctx.fillRect(10, 46, 9, 4);

        ctx.restore();
      }

      // Floating boarding popups
      for (const pop of st.popups) {
        ctx.fillStyle = `rgba(255, 212, 59, ${Math.min(1, pop.life / 25)})`;
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(pop.text, pop.x, pop.y);
      }
    };

    if (status !== 'playing') {
      renderScene();
      return;
    }

    const tick = () => {
      if (lockedRef.current) return;
      const st = stateRef.current;
      const now = Date.now();
      const dt = Math.min(80, now - st.lastTick);
      st.lastTick = now;

      st.timeLeftMs = Math.max(0, st.timeLeftMs - dt);
      setTimeLeft(Math.ceil(st.timeLeftMs / 1000));
      if (st.timeLeftMs <= 0) {
        playWinFx(mutedRef.current);
        setStatus('over');
        const dur = Math.max(1, Math.round((now - st.startTime) / 1000));
        onGameEnd(st.score, dur, true);
        return;
      }

      if (st.invulnFrames > 0) st.invulnFrames -= 1;

      if (st.keys.up) st.speed = Math.min(7.8, st.speed + 0.14);
      else if (st.keys.down) st.speed = Math.max(1.2, st.speed - 0.18);
      else st.speed += (3.8 - st.speed) * 0.04;

      setSpeedKmh(Math.round(st.speed * 14));

      let targetTilt = 0;
      if (st.keys.left) {
        st.busX -= 4.0;
        targetTilt = -0.09;
      }
      if (st.keys.right) {
        st.busX += 4.0;
        targetTilt = 0.09;
      }
      st.tilt += (targetTilt - st.tilt) * 0.22;
      st.busX = Math.max(ROAD_LEFT + 30, Math.min(ROAD_RIGHT - 30, st.busX));

      st.scroll += st.speed;
      if (Math.floor(st.scroll) % 24 === 0) {
        st.score += 1;
        setScore(st.score);
      }

      // Move Bus Stop
      st.stop.y += st.speed;
      if (
        !st.stop.boarded &&
        st.busX >= ROAD_RIGHT - 82 &&
        st.busY >= st.stop.y - 10 &&
        st.busY <= st.stop.y + 122 &&
        st.speed <= 4.3
      ) {
        st.stop.boarded = true;
        const pts = st.stop.passengers * 60;
        st.passengers += st.stop.passengers;
        st.score += pts;
        st.timeLeftMs = Math.min(90000, st.timeLeftMs + 6000);
        st.popups.push({
          x: st.busX - 24,
          y: st.busY - 58,
          text: `+${pts} · +6s`,
          life: 45,
        });
        setPassengers(st.passengers);
        setScore(st.score);
        playScoreFx(mutedRef.current);
      }
      if (st.stop.y > canvas.height + 70) {
        st.stop = {
          y: -250 - Math.random() * 170,
          boarded: false,
          passengers: 2 + Math.floor(Math.random() * 4),
        };
      }

      for (let i = st.popups.length - 1; i >= 0; i--) {
        st.popups[i].y -= 1.2;
        st.popups[i].life -= 1;
        if (st.popups[i].life <= 0) st.popups.splice(i, 1);
      }

      // Traffic update
      for (let i = 0; i < st.traffic.length; i++) {
        const car = st.traffic[i];
        car.y += st.speed - car.speed * 0.45;
        if (car.y > canvas.height + 85) {
          st.traffic[i] = spawnTraffic(-85 - Math.random() * 180);
          continue;
        }
        if (
          st.invulnFrames === 0 &&
          Math.abs(st.busX - car.x) < 21 + car.w / 2 - 4 &&
          Math.abs(st.busY - car.y) < 44 + car.h / 2 - 6
        ) {
          st.health -= 1;
          st.invulnFrames = 65;
          setHealth(st.health);
          playGameOverFx(mutedRef.current);
          if (st.health <= 0) {
            setStatus('over');
            const dur = Math.max(1, Math.round((now - st.startTime) / 1000));
            onGameEnd(st.score, dur, true);
            return;
          }
        }
      }

      renderScene();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return stopLoop;
  }, [status, onGameEnd, stopLoop]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm font-mono-num">
          <span className="px-3 py-1 rounded-lg bg-blue-500/20 text-blue-100 border border-blue-400/35 font-bold">
            Score: {score}
          </span>
          <span className="px-3 py-1 rounded-lg bg-sky-500/20 text-sky-100 border border-sky-400/35 font-semibold">
            Passengers: {passengers}
          </span>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-700/80 text-slate-100 border border-slate-500/40 font-semibold">
            <Gauge className="w-3.5 h-3.5 text-amber-400" />
            {speedKmh} km/h
          </span>
          <span className="px-3 py-1 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-400/35 font-semibold">
            Armor: {'♥'.repeat(Math.max(0, health))}
          </span>
          <span className="px-3 py-1 rounded-lg bg-amber-500/25 text-amber-100 border border-amber-400/35 font-semibold">
            Time: {timeLeft}s
          </span>
          <span className="px-3 py-1 rounded-lg bg-slate-900 text-amber-300 border border-amber-400/30 font-semibold">
            Best: {Math.max(bestScore, score)}
          </span>
        </div>

        <button
          type="button"
          onClick={startGame}
          disabled={locked}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{status === 'playing' ? 'Restart Route' : 'Start Coach'}</span>
        </button>
      </div>

      <div className="relative flex justify-center">
        <canvas
          ref={canvasRef}
          width={640}
          height={420}
          className="w-full max-w-[640px] aspect-[16/10] rounded-xl border-2 border-slate-500/45 shadow-lg bg-[#334155]"
        />

        {status !== 'playing' && !locked ? (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/76 backdrop-blur-sm rounded-xl p-4">
            <div className="max-w-sm w-full rounded-2xl border border-amber-400/35 bg-slate-900/92 p-5 sm:p-6 text-center text-white shadow-2xl gb-game-pop">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/35 text-[10px] font-bold uppercase tracking-widest text-amber-300 mb-2">
                {status === 'over' ? 'Shift Finished' : 'Highway Coach Sim'}
              </span>
              <p className="font-display text-2xl font-bold text-amber-300 mb-1.5">
                {status === 'over' ? 'Route Complete!' : 'Real Bus Driving'}
              </p>
              <p className="text-xs sm:text-sm text-slate-200/90 mb-5 leading-relaxed">
                {status === 'over'
                  ? `Score: ${score.toLocaleString()} · Passengers: ${passengers} · Best: ${Math.max(bestScore, score).toLocaleString()}`
                  : 'Drive your royal blue & yellow tour coach down the sunlit highway, weave through traffic, and board passengers at right-curb BUS STOP shelters!'}
              </p>
              <button
                type="button"
                onClick={startGame}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-bold text-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-lg"
              >
                {status === 'over' ? 'Drive Route Again' : 'Start Driving'}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Touch Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2 select-none">
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.left = true)}
          onPointerUp={() => (stateRef.current.keys.left = false)}
          onPointerLeave={() => (stateRef.current.keys.left = false)}
          className="px-4 py-2.5 rounded-lg bg-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1 active:bg-blue-500 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Steer Left
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.up = true)}
          onPointerUp={() => (stateRef.current.keys.up = false)}
          onPointerLeave={() => (stateRef.current.keys.up = false)}
          className="px-4 py-2.5 rounded-lg bg-blue-600 text-white font-semibold text-xs active:bg-blue-400 cursor-pointer"
        >
          Gas +
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.down = true)}
          onPointerUp={() => (stateRef.current.keys.down = false)}
          onPointerLeave={() => (stateRef.current.keys.down = false)}
          className="px-4 py-2.5 rounded-lg bg-rose-600 text-white font-semibold text-xs active:bg-rose-400 cursor-pointer"
        >
          Brake (Stop)
        </button>
        <button
          type="button"
          onPointerDown={() => (stateRef.current.keys.right = true)}
          onPointerUp={() => (stateRef.current.keys.right = false)}
          onPointerLeave={() => (stateRef.current.keys.right = false)}
          className="px-4 py-2.5 rounded-lg bg-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1 active:bg-blue-500 cursor-pointer"
        >
          Steer Right <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
