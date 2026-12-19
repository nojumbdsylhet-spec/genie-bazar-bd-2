import { Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  playGameOverFx,
  playMoveFx,
  playScoreFx,
  playStartFx,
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

function buildBirdModel(): {
  group: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xfacc15, roughness: 0.32, clearcoat: 0.7 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.5 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), bodyMat);
  body.scale.set(0.9, 0.85, 1.3);
  body.castShadow = true;
  group.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), bellyMat);
  belly.position.set(0, -0.22, -0.1);
  group.add(belly);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 8), beakMat);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.05, -1.12);
  group.add(beak);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x0f172a })
    );
    eye.position.set(s * 0.38, 0.28, -0.72);
    group.add(eye);
  }

  const mkWing = (side: number) => {
    const p = new THREE.Group();
    p.position.set(side * 0.55, 0.1, 0);
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.82), wingMat);
    w.position.x = side * 0.72;
    p.add(w);
    return p;
  };
  const wingL = mkWing(-1);
  const wingR = mkWing(1);
  group.add(wingL, wingR);

  return { group, wingL, wingR };
}

export function FlyingBird3DGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({ score: 0 });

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

  const orbitRef = useRef(createOrbitState(0.7, 0.18, 12.5));
  const simRef = useRef({
    y: 6,
    vy: 0,
    flapTimer: 0,
    score: 0,
    startTime: 0,
    resetSignal: false,
  });

  const flap = useCallback(() => {
    if (statusRef.current !== 'playing') return;
    simRef.current.vy = 9.2;
    simRef.current.flapTimer = 0.25;
    playMoveFx(mutedRef.current);
  }, []);

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.y = 6.5;
    s.vy = 4.5;
    s.score = 0;
    s.startTime = Date.now();
    s.resetSignal = true;
    orbitRef.current.targetYaw = 0.7;
    orbitRef.current.targetPitch = 0.18;
    orbitRef.current.targetDistance = 12.5;
    setHud({ score: 0 });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0.7;
    orbitRef.current.targetPitch = 0.18;
    orbitRef.current.targetDistance = 12.5;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        if (statusRef.current === 'playing') {
          e.preventDefault();
          flap();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flap]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createGameRenderer(container, {
      fov: 58,
      fogColor: 0xbae6fd,
      fogNear: 45,
      fogFar: 185,
      exposure: 1.08,
    });
    const { renderer, scene, camera, isSoftwareGl } = bundle;

    scene.add(createSkyDome('#0284c7', '#bae6fd', '#e0f2fe'));
    addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xbae6fd,
      groundColor: 0x15803d,
      sunIntensity: 2.1,
      hemiIntensity: 1.0,
      sunPos: [26, 48, 22],
      shadowRange: 30,
    });

    // Green valley below
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 260),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -4;
    ground.receiveShadow = true;
    scene.add(ground);

    // Bird
    const bird = buildBirdModel();
    bird.group.position.set(0, 6.5, 0);
    scene.add(bird.group);

    // Emerald pipe gates with gaps
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4, metalness: 0.2 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.35, metalness: 0.3 });
    const pipes: { group: THREE.Group; z: number; gapY: number; passed: boolean }[] = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const gapY = 3.5 + ((i * 2.3) % 5);
      const bottom = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 14, 14), pipeMat);
      bottom.position.y = gapY - 3.0 - 7;
      g.add(bottom);
      const bCap = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.7, 14), capMat);
      bCap.position.y = gapY - 3.0;
      g.add(bCap);

      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 14, 14), pipeMat);
      top.position.y = gapY + 3.0 + 7;
      g.add(top);
      const tCap = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.7, 14), capMat);
      tCap.position.y = gapY + 3.0;
      g.add(tCap);

      const z = -22 - i * 18;
      g.position.z = z;
      scene.add(g);
      pipes.push({ group: g, z, gapY, passed: false });
    }

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: -0.1,
      maxPitch: 1.15,
      minDistance: 7,
      maxDistance: 24,
    });

    const ro = new ResizeObserver(() => bundle.resize());
    ro.observe(container);

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    const loop = createFrameLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      const s = simRef.current;
      const orb = orbitRef.current;
      const st = statusRef.current;

      if (s.resetSignal) {
        s.resetSignal = false;
        pipes.forEach((p, i) => {
          p.z = -24 - i * 18;
          p.passed = false;
          p.group.position.z = p.z;
        });
      }

      const active = st === 'playing';
      const cruising = st === 'idle';
      const worldSpeed = active ? 13.5 : cruising ? 6 : 0;

      if (active) {
        s.vy -= 22 * dt;
        s.y += s.vy * dt;
        if (s.flapTimer > 0) s.flapTimer -= dt;
        if (s.y < -2.6 || s.y > 16.5) {
          const finalScore = Math.round(s.score);
          playGameOverFx(mutedRef.current);
          setStatus('crashed');
          setHud({ score: finalScore });
          onGameEndRef.current(
            finalScore,
            Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
            false
          );
          return;
        }
      } else if (cruising) {
        s.y = 6.5 + Math.sin(elapsed * 2.4) * 0.85;
      }

      bird.group.position.y = s.y;
      bird.group.rotation.x = active ? THREE.MathUtils.clamp(s.vy * 0.06, -0.5, 0.5) : 0;
      const wingAngle = s.flapTimer > 0 ? Math.sin(elapsed * 32) * 0.9 : Math.sin(elapsed * 12) * 0.45;
      bird.wingL.rotation.z = -wingAngle;
      bird.wingR.rotation.z = wingAngle;

      for (const p of pipes) {
        p.z += worldSpeed * dt;
        if (p.z > 16) {
          p.z -= 108;
          p.passed = false;
        }
        p.group.position.z = p.z;

        if (active && !p.passed && p.z > 0) {
          p.passed = true;
          s.score += 1;
          setHud({ score: s.score });
          playScoreFx(mutedRef.current);
        }

        if (active && Math.abs(p.z) < 1.55 && Math.abs(s.y - p.gapY) > 2.35) {
          const finalScore = Math.round(s.score);
          playGameOverFx(mutedRef.current);
          setStatus('crashed');
          setHud({ score: finalScore });
          onGameEndRef.current(
            finalScore,
            Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
            false
          );
          return;
        }
      }

      const mode = cameraModeRef.current;
      if (cruising && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.25;
      }
      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 6);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 6);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 6);

      if (mode === 'cockpit' && active) {
        camPos.set(0, s.y + 0.35, -0.7);
        lookTarget.set(0, s.y, -24);
      } else if (mode === 'overhead' && active) {
        camPos.set(8, s.y + 18, 6);
        lookTarget.set(0, s.y, -6);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(Math.sin(orb.yaw) * horiz, s.y + vert, Math.cos(orb.yaw) * horiz);
        lookTarget.set(0, s.y, -3);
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
    <div className="relative w-full h-[64vh] min-h-[420px] max-h-[680px] rounded-2xl overflow-hidden bg-sky-900 border border-white/15 shadow-2xl select-none">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2 text-white">
        <div
          className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          Pipes <strong className="font-mono-num text-yellow-300">{hud.score}</strong>
        </div>
        <div
          className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold text-amber-300 font-mono-num"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          Best {bestScore}
        </div>
      </div>

      {/* Dedicated mobile-friendly flap button */}
      {status === 'playing' ? (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            flap();
          }}
          className="absolute right-4 bottom-16 z-20 px-5 py-3.5 rounded-full bg-yellow-400 text-slate-950 font-extrabold text-sm shadow-xl active:scale-95 transition-transform cursor-pointer touch-manipulation"
        >
          FLAP
        </button>
      ) : null}

      <Camera3DDock
        mode={cameraMode}
        onModeChange={(m) => {
          playMoveFx(muted);
          setCameraMode(m);
        }}
        onReset360={resetCamera360}
        accent="#facc15"
        accentText="#0f172a"
      />

      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-yellow-300 mb-1">
              Real 3D · 360° Sky Valley
            </span>
            <h3 className="font-display text-lg font-bold">Flying Bird 3D</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag screen to rotate 360°! Press Space/Up or tap FLAP to fly between emerald gates.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-yellow-400 text-slate-950 font-extrabold text-sm hover:bg-yellow-300 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Flight</span>
            </button>
          </div>
        </div>
      ) : null}

      {status === 'crashed' ? (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(2,6,23,0.72)' }}
        >
          <div
            className="rounded-2xl border border-white/25 p-6 text-center text-white max-w-xs w-full shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.95)' }}
          >
            <h3 className="font-display text-2xl font-bold text-rose-400">Crashed!</h3>
            <p className="text-xs text-white/75 mt-1">
              Score: <strong className="text-yellow-300 font-mono-num">{hud.score}</strong>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-yellow-400 text-slate-950 font-extrabold text-sm hover:bg-yellow-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Fly Again</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
