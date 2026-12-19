import { Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  playGameOverFx,
  playMoveFx,
  playScoreFx,
  playStartFx,
  playWinFx,
} from '../../../lib/gameAudio.ts';
import { Camera3DDock } from '../three/Camera3DDock.tsx';
import {
  addOutdoorLighting,
  attach360PointerDrag,
  createFrameLoop,
  createGameRenderer,
  createOrbitState,
  createSkyDome,
  type Camera3DMode,
} from '../three/threeSceneUtils.ts';

interface GameProps {
  muted: boolean;
  bestScore: number;
  locked?: boolean;
  onGameStart: () => void;
  onGameEnd: (score: number, durationSeconds: number, completed: boolean) => void;
}

const HOOP_Z = -9.5;
const HOOP_Y = 4.6;
const HOOP_R = 0.72;

export function BasketballShot3DGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'done'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [aimX, setAimX] = useState(0);
  const [power, setPower] = useState(68);
  const [hud, setHud] = useState({ score: 0, streak: 0, shotsLeft: 10, feedback: '' });

  const statusRef = useRef(status);
  statusRef.current = status;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const cameraModeRef = useRef<Camera3DMode>(cameraMode);
  cameraModeRef.current = cameraMode;
  const onGameStartRef = useRef(onGameStart);
  onGameStartRef.current = onGameStart;
  const onGameEndRef = useRef(onGameEnd);
  onGameEndRef.current = onGameEnd;

  const orbitRef = useRef(createOrbitState(0, 0.24, 15.5));
  const simRef = useRef({
    ballPos: new THREE.Vector3(0, 2.2, 4.5),
    ballVel: new THREE.Vector3(),
    inFlight: false,
    scoredThisShot: false,
    score: 0,
    streak: 0,
    shotsLeft: 10,
    aimX: 0,
    power: 68,
    startTime: 0,
    flightTime: 0,
  });

  useEffect(() => {
    simRef.current.aimX = aimX;
  }, [aimX]);
  useEffect(() => {
    simRef.current.power = power;
  }, [power]);

  const shoot = useCallback(() => {
    const s = simRef.current;
    if (statusRef.current !== 'playing' || s.inFlight || s.shotsLeft <= 0) return;
    s.inFlight = true;
    s.scoredThisShot = false;
    s.flightTime = 0;
    s.ballPos.set(0, 2.2, 4.5);
    const pFactor = 0.72 + (s.power / 100) * 0.56;
    s.ballVel.set(s.aimX * 4.2, 10.6 * pFactor, -10.8 * pFactor);
    playMoveFx(mutedRef.current);
  }, []);

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.score = 0;
    s.streak = 0;
    s.shotsLeft = 10;
    s.inFlight = false;
    s.scoredThisShot = false;
    s.ballPos.set(0, 2.2, 4.5);
    s.ballVel.set(0, 0, 0);
    s.startTime = Date.now();
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.24;
    orbitRef.current.targetDistance = 15.5;
    setHud({ score: 0, streak: 0, shotsLeft: 10, feedback: 'Adjust aim & power, then tap SHOOT!' });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.24;
    orbitRef.current.targetDistance = 15.5;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (statusRef.current !== 'playing') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        setAimX((v) => Math.max(-1, Number((v - 0.12).toFixed(2))));
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        setAimX((v) => Math.min(1, Number((v + 0.12).toFixed(2))));
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        setPower((v) => Math.min(100, v + 4));
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        setPower((v) => Math.max(25, v - 4));
      } else if (e.key === ' ') {
        e.preventDefault();
        shoot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shoot]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createGameRenderer(container, {
      fov: 56,
      fogColor: 0xfde68a,
      fogNear: 50,
      fogFar: 185,
      exposure: 1.08,
    });
    const { renderer, scene, camera, isSoftwareGl } = bundle;

    scene.add(createSkyDome('#1e3a8a', '#fb923c', '#fed7aa'));
    addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xfed7aa,
      groundColor: 0x334155,
      sunIntensity: 2.15,
      hemiIntensity: 1.0,
      sunPos: [22, 38, 22],
      shadowRange: 26,
    });

    // Painted asphalt streetball court
    const court = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 30),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 })
    );
    court.rotation.x = -Math.PI / 2;
    court.receiveShadow = true;
    scene.add(court);

    const keyZone = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 11),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.75 })
    );
    keyZone.rotation.x = -Math.PI / 2;
    keyZone.position.set(0, 0.01, -6.5);
    keyZone.receiveShadow = true;
    scene.add(keyZone);

    // Three-point arc
    const arc = new THREE.Mesh(
      new THREE.RingGeometry(8.4, 8.65, 36, 1, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
    );
    arc.rotation.x = -Math.PI / 2;
    arc.position.set(0, 0.02, -6.2);
    scene.add(arc);

    // Hoop stanchion, glass backboard, rim & net
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.35 });
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 0.45), poleMat);
    pole.position.set(0, 3.1, HOOP_Z - 1.35);
    pole.castShadow = !isSoftwareGl;
    scene.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.32, 1.35), poleMat);
    arm.position.set(0, 5.1, HOOP_Z - 0.72);
    scene.add(arm);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.2, 0.14),
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.1,
        metalness: 0.05,
        transparent: true,
        opacity: 0.72,
      })
    );
    board.position.set(0, HOOP_Y + 0.82, HOOP_Z - 0.8);
    scene.add(board);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(HOOP_R, 0.075, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xea580c, metalness: 0.6, roughness: 0.3 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, HOOP_Y, HOOP_Z);
    scene.add(rim);

    const net = new THREE.Mesh(
      new THREE.CylinderGeometry(HOOP_R, HOOP_R * 0.56, 1.05, 12, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        wireframe: true,
        side: THREE.DoubleSide,
      })
    );
    net.position.set(0, HOOP_Y - 0.55, HOOP_Z);
    scene.add(net);

    // Basketball
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 20, 16),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.62, metalness: 0.05 })
    );
    ball.castShadow = !isSoftwareGl;
    ball.position.copy(simRef.current.ballPos);
    scene.add(ball);

    // Aim arrow indicator
    const aimGuide = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 1.8, 10),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 })
    );
    aimGuide.rotation.x = -Math.PI / 2;
    scene.add(aimGuide);

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: 0.08,
      maxPitch: 1.15,
      minDistance: 8,
      maxDistance: 28,
    });

    const ro = new ResizeObserver(() => bundle.resize());
    ro.observe(container);

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    const loop = createFrameLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      const s = simRef.current;
      const orb = orbitRef.current;
      const st = statusRef.current;

      aimGuide.visible = st === 'playing' && !s.inFlight;
      if (aimGuide.visible) {
        aimGuide.position.set(s.aimX * 1.4, 2.2, 2.6);
        aimGuide.rotation.z = -s.aimX * 0.35;
      }

      if (s.inFlight) {
        s.flightTime += dt;
        const prevY = s.ballPos.y;
        s.ballVel.y -= 9.8 * dt;
        s.ballPos.addScaledVector(s.ballVel, dt);
        ball.rotation.x -= dt * 10;

        // Backboard bounce
        if (s.ballPos.z < HOOP_Z - 0.5 && s.ballPos.y > HOOP_Y - 0.2 && s.ballPos.y < HOOP_Y + 2.0 && Math.abs(s.ballPos.x) < 1.7) {
          s.ballVel.z = Math.abs(s.ballVel.z) * 0.55;
        }

        // Floor bounce
        if (s.ballPos.y < 0.46) {
          s.ballPos.y = 0.46;
          s.ballVel.y *= -0.52;
        }

        // Swish / score check
        if (!s.scoredThisShot && prevY >= HOOP_Y && s.ballPos.y < HOOP_Y) {
          const distToRim = Math.hypot(s.ballPos.x, s.ballPos.z - HOOP_Z);
          if (distToRim < HOOP_R * 1.15) {
            s.scoredThisShot = true;
            s.streak += 1;
            const gained = 100 + (s.streak > 1 ? s.streak * 25 : 0);
            s.score += gained;
            playScoreFx(mutedRef.current);
            setHud((h) => ({ ...h, score: s.score, streak: s.streak, feedback: `SWISH! +${gained} pts` }));
          }
        }

        if (s.flightTime > 2.6 || s.ballPos.z < -18) {
          s.inFlight = false;
          s.shotsLeft -= 1;
          if (!s.scoredThisShot) {
            s.streak = 0;
            playGameOverFx(mutedRef.current);
          }
          if (s.shotsLeft <= 0) {
            playWinFx(mutedRef.current);
            setStatus('done');
            setHud({ score: s.score, streak: s.streak, shotsLeft: 0, feedback: 'Session complete!' });
            onGameEndRef.current(
              s.score,
              Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
              true
            );
          } else {
            s.ballPos.set(0, 2.2, 4.5);
            setHud((h) => ({
              ...h,
              shotsLeft: s.shotsLeft,
              streak: s.streak,
              feedback: s.scoredThisShot ? 'Nice shot! Shoot again!' : 'Missed — adjust aim/power!',
            }));
          }
        }
      } else {
        s.ballPos.set(0, 2.2 + Math.sin(elapsed * 3) * 0.08, 4.5);
      }

      ball.position.copy(s.ballPos);

      const mode = cameraModeRef.current;
      if (st === 'idle' && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.25;
      }
      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 6);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 6);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 6);

      if (mode === 'cockpit' && st === 'playing') {
        camPos.set(0, 3.1, 6.2);
        lookTarget.set(s.aimX * 2, HOOP_Y, HOOP_Z);
      } else if (mode === 'overhead' && st === 'playing') {
        camPos.set(0, 22, 4);
        lookTarget.set(0, 0, -4);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(Math.sin(orb.yaw) * horiz, Math.max(2, vert + 2.4), -1.5 + Math.cos(orb.yaw) * horiz);
        lookTarget.set(0, 3.4, HOOP_Z * 0.55);
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);
      renderer.render(scene, camera);
    });

    return () => {
      loop.stop();
      detachDrag();
      ro.disconnect();
      bundle.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-[64vh] min-h-[420px] max-h-[680px] rounded-2xl overflow-hidden bg-slate-900 border border-white/15 shadow-2xl select-none">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2 text-white">
        <div
          className="flex items-center gap-3 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          <span>Score <strong className="font-mono-num text-orange-300">{hud.score}</strong></span>
          <span className="text-white/30">|</span>
          <span>Shots <strong className="font-mono-num text-sky-300">{hud.shotsLeft}</strong></span>
          {hud.streak > 1 ? (
            <>
              <span className="text-white/30">|</span>
              <span className="text-amber-300">Streak x{hud.streak}</span>
            </>
          ) : null}
        </div>
        <div
          className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold text-amber-300 font-mono-num"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          Best {bestScore}
        </div>
      </div>

      {/* Shot Controls */}
      {status === 'playing' ? (
        <div
          className="absolute left-3 right-3 bottom-14 z-20 mx-auto max-w-md rounded-2xl border border-white/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-white"
          style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
        >
          <label className="text-[11px] font-semibold flex items-center gap-2">
            <span>Aim</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={aimX}
              onChange={(e) => setAimX(Number(e.target.value))}
              className="w-20 accent-orange-400"
            />
          </label>
          <label className="text-[11px] font-semibold flex items-center gap-2">
            <span>Power {power}%</span>
            <input
              type="range"
              min={25}
              max={100}
              step={1}
              value={power}
              onChange={(e) => setPower(Number(e.target.value))}
              className="w-20 accent-sky-400"
            />
          </label>
          <button
            type="button"
            onClick={shoot}
            className="px-4 py-1.5 rounded-xl bg-orange-500 text-white font-extrabold text-xs hover:bg-orange-400 cursor-pointer"
          >
            SHOOT
          </button>
        </div>
      ) : null}

      <Camera3DDock
        mode={cameraMode}
        onModeChange={(m) => {
          playMoveFx(muted);
          setCameraMode(m);
        }}
        onReset360={resetCamera360}
        accent="#f97316"
        accentText="#ffffff"
      />

      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-orange-300 mb-1">
              Real 3D · 360° Streetball Court
            </span>
            <h3 className="font-display text-lg font-bold">Basketball Shot 3D</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag court to rotate 360°! Aim with sliders or Arrows + Space to swish 10 shots.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-orange-500 text-white font-extrabold text-sm hover:bg-orange-400 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Hoops</span>
            </button>
          </div>
        </div>
      ) : null}

      {status === 'done' ? (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(2,6,23,0.72)' }}
        >
          <div
            className="rounded-2xl border border-white/25 p-6 text-center text-white max-w-xs w-full shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.95)' }}
          >
            <h3 className="font-display text-2xl font-bold text-orange-400">Session Done!</h3>
            <p className="text-xs text-white/75 mt-1">
              Final Score: <strong className="text-amber-300 font-mono-num">{hud.score}</strong>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-orange-500 text-white font-extrabold text-sm hover:bg-orange-400 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
