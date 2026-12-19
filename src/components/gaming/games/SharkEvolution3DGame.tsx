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

function buildSharkModel(): { group: THREE.Group; tail: THREE.Group } {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x334155,
    metalness: 0.25,
    roughness: 0.35,
    clearcoat: 0.8,
  });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });

  // Streamlined body (-Z nose forward)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 14), bodyMat);
  torso.scale.set(0.85, 0.72, 2.35);
  torso.castShadow = true;
  group.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.82, 14, 10), bellyMat);
  belly.scale.set(0.75, 0.48, 2.05);
  belly.position.y = -0.26;
  group.add(belly);

  // Dorsal fin
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.35, 5), bodyMat);
  dorsal.position.set(0, 0.85, 0.15);
  dorsal.rotation.x = -0.3;
  group.add(dorsal);

  // Pectoral fins
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.72), bodyMat);
    fin.position.set(s * 0.95, -0.2, -0.35);
    fin.rotation.y = s * -0.45;
    fin.rotation.z = s * -0.18;
    group.add(fin);

    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x0f172a })
    );
    eye.position.set(s * 0.56, 0.18, -1.52);
    group.add(eye);
  }

  // Animated tail
  const tail = new THREE.Group();
  tail.position.set(0, 0, 2.05);
  const stalk = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.4, 8), bodyMat);
  stalk.rotation.x = Math.PI / 2;
  stalk.position.z = 0.65;
  tail.add(stalk);
  const fluke = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.9, 0.85), bodyMat);
  fluke.position.z = 1.4;
  tail.add(fluke);
  group.add(tail);

  return { group, tail };
}

export function SharkEvolution3DGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({ score: 0, eaten: 0, size: 1 });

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

  const orbitRef = useRef(createOrbitState(0.28, 0.24, 13));
  const simRef = useRef({
    x: 0,
    y: 4,
    z: 0,
    angle: 0,
    score: 0,
    eaten: 0,
    size: 1,
    startTime: 0,
    keys: { left: false, right: false, up: false, down: false, lunge: false },
  });

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.x = 0;
    s.y = 4;
    s.z = 0;
    s.angle = 0;
    s.score = 0;
    s.eaten = 0;
    s.size = 1;
    s.startTime = Date.now();
    orbitRef.current.targetYaw = 0.28;
    orbitRef.current.targetPitch = 0.24;
    orbitRef.current.targetDistance = 13;
    setHud({ score: 0, eaten: 0, size: 1 });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0.28;
    orbitRef.current.targetPitch = 0.24;
    orbitRef.current.targetDistance = 13;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        if (statusRef.current === 'playing') e.preventDefault();
      }
      const k = simRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') k.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') k.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') k.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') k.down = true;
      if (e.key === ' ') k.lunge = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = simRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') k.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') k.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') k.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') k.down = false;
      if (e.key === ' ') k.lunge = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createGameRenderer(container, {
      fov: 60,
      fogColor: 0x0c4a6e,
      fogNear: 20,
      fogFar: 95,
      exposure: 1.05,
    });
    const { renderer, scene, camera, isSoftwareGl } = bundle;

    // Underwater gradient dome
    scene.add(
      createSkyDome('#082f49', '#0284c7', '#0f766e', new THREE.Vector3(0.2, 0.9, -0.3))
    );
    addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0x38bdf8,
      groundColor: 0x0f766e,
      sunColor: 0xbae6fd,
      sunIntensity: 1.85,
      hemiIntensity: 1.15,
      sunPos: [12, 40, 10],
      shadowRange: 30,
    });

    // Sandy seabed
    const seabed = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ color: 0xc29e6f, roughness: 0.95 })
    );
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.y = -4;
    seabed.receiveShadow = true;
    scene.add(seabed);

    // Coral reefs & kelp
    const coralColors = [0xf43f5e, 0xf97316, 0xa855f7, 0x10b981];
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 10 + Math.random() * 34;
      const coral = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.1 + Math.random() * 1.4, 0),
        new THREE.MeshStandardMaterial({
          color: coralColors[i % coralColors.length],
          roughness: 0.78,
        })
      );
      coral.position.set(Math.cos(a) * r, -3.2, Math.sin(a) * r);
      scene.add(coral);
    }

    // Rising bubbles
    const bubbleGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.5 });
    const bubbles: THREE.Mesh[] = [];
    for (let i = 0; i < 32; i++) {
      const b = new THREE.Mesh(bubbleGeo, bubbleMat);
      b.position.set((Math.random() - 0.5) * 44, -3 + Math.random() * 18, (Math.random() - 0.5) * 44);
      scene.add(b);
      bubbles.push(b);
    }

    // Shark
    const shark = buildSharkModel();
    shark.group.position.set(0, 4, 0);
    scene.add(shark.group);

    // Fish prey
    const fishPalette = [0xfacc15, 0xfb923c, 0x38bdf8, 0xf472b6];
    const fishes: { mesh: THREE.Mesh; x: number; y: number; z: number; vx: number; vz: number }[] = [];
    const spawnFish = () => ({
      x: (Math.random() - 0.5) * 42,
      y: Math.random() * 8,
      z: (Math.random() - 0.5) * 42,
      vx: (Math.random() - 0.5) * 5,
      vz: (Math.random() - 0.5) * 5,
    });
    for (let i = 0; i < 18; i++) {
      const fp = spawnFish();
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.38, 1.15, 8),
        new THREE.MeshStandardMaterial({ color: fishPalette[i % fishPalette.length], roughness: 0.3 })
      );
      m.rotation.x = Math.PI / 2;
      m.position.set(fp.x, fp.y, fp.z);
      scene.add(m);
      fishes.push({ mesh: m, ...fp });
    }

    // Sea Mines (avoid!)
    const mineMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const mines: { mesh: THREE.Group; x: number; y: number; z: number }[] = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), mineMat));
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), glowMat);
      beacon.position.y = 0.92;
      g.add(beacon);
      const a = (i / 5) * Math.PI * 2;
      const mx = Math.cos(a) * 18;
      const my = 2 + (i % 3) * 2.5;
      const mz = Math.sin(a) * 18;
      g.position.set(mx, my, mz);
      scene.add(g);
      mines.push({ mesh: g, x: mx, y: my, z: mz });
    }

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: -0.2,
      maxPitch: 1.25,
      minDistance: 7,
      maxDistance: 28,
    });

    const ro = new ResizeObserver(() => bundle.resize());
    ro.observe(container);

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let hudTimer = 0;

    const loop = createFrameLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      const s = simRef.current;
      const orb = orbitRef.current;
      const st = statusRef.current;

      const active = st === 'playing';
      const cruising = st === 'idle';

      // Bubbles float up
      for (const b of bubbles) {
        b.position.y += dt * 2.2;
        if (b.position.y > 16) b.position.y = -3.5;
      }

      if (active) {
        const turn = (s.keys.left ? 1 : 0) - (s.keys.right ? 1 : 0);
        s.angle += turn * 2.6 * dt;
        const vert = (s.keys.up ? 1 : 0) - (s.keys.down ? 1 : 0);
        s.y = THREE.MathUtils.clamp(s.y + vert * 8.5 * dt, -1.5, 11.5);
        const speed = s.keys.lunge ? 18 : 10.5;
        s.x = THREE.MathUtils.clamp(s.x - Math.sin(s.angle) * speed * dt, -28, 28);
        s.z = THREE.MathUtils.clamp(s.z - Math.cos(s.angle) * speed * dt, -28, 28);
      } else if (cruising) {
        s.angle = elapsed * 0.45;
        s.x = Math.cos(elapsed * 0.45) * 7;
        s.z = Math.sin(elapsed * 0.45) * 7;
        s.y = 4 + Math.sin(elapsed) * 0.8;
      }

      shark.group.position.set(s.x, s.y, s.z);
      shark.group.rotation.y = s.angle;
      shark.group.scale.setScalar(s.size);
      shark.tail.rotation.y = Math.sin(elapsed * (s.keys.lunge ? 18 : 9)) * 0.42;

      for (const f of fishes) {
        f.x += f.vx * dt;
        f.z += f.vz * dt;
        if (Math.abs(f.x) > 26) f.vx *= -1;
        if (Math.abs(f.z) > 26) f.vz *= -1;
        f.mesh.position.set(f.x, f.y + Math.sin(elapsed * 3 + f.x) * 0.25, f.z);
        if (active && Math.hypot(f.x - s.x, f.y - s.y, f.z - s.z) < 1.85 * s.size) {
          const nf = spawnFish();
          Object.assign(f, nf);
          s.eaten += 1;
          s.score += 60;
          s.size = Math.min(1.65, 1 + s.eaten * 0.03);
          playScoreFx(mutedRef.current);
        }
      }

      for (const m of mines) {
        m.mesh.position.y = m.y + Math.sin(elapsed * 2 + m.x) * 0.3;
        if (active && Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z) < 1.55 * s.size) {
          const finalScore = Math.round(s.score);
          playGameOverFx(mutedRef.current);
          setStatus('crashed');
          setHud({ score: finalScore, eaten: s.eaten, size: Number(s.size.toFixed(2)) });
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
        orb.targetYaw += dt * 0.26;
      } else if (mode === 'chase' && !orb.dragging && performance.now() - orb.lastDragTime > 1800) {
        orb.targetYaw = THREE.MathUtils.lerp(orb.targetYaw, s.angle, dt * 1.4);
      }

      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 6);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 6);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 6);

      if (mode === 'cockpit' && active) {
        camPos.set(s.x, s.y + 0.8, s.z);
        lookTarget.set(s.x - Math.sin(s.angle) * 16, s.y, s.z - Math.cos(s.angle) * 16);
      } else if (mode === 'overhead' && active) {
        camPos.set(s.x, s.y + 22, s.z + 6);
        lookTarget.set(s.x, s.y, s.z);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(s.x + Math.sin(orb.yaw) * horiz, s.y + vert + 1.2, s.z + Math.cos(orb.yaw) * horiz);
        lookTarget.set(s.x, s.y, s.z);
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);
      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.12 && active) {
        hudTimer = 0;
        setHud({ score: Math.round(s.score), eaten: s.eaten, size: Number(s.size.toFixed(2)) });
      }
    });

    return () => {
      loop.stop();
      detachDrag();
      ro.disconnect();
      bundle.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-[64vh] min-h-[420px] max-h-[680px] rounded-2xl overflow-hidden bg-sky-950 border border-white/15 shadow-2xl select-none">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2 text-white">
        <div
          className="flex items-center gap-3 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          <span>Score <strong className="font-mono-num text-cyan-300">{hud.score}</strong></span>
          <span className="text-white/30">|</span>
          <span>Fish <strong className="font-mono-num text-amber-300">{hud.eaten}</strong></span>
          <span className="text-white/30">|</span>
          <span>Size <strong className="font-mono-num text-emerald-300">{hud.size}x</strong></span>
        </div>
        <div
          className="flex items-center gap-2 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold text-amber-300 font-mono-num"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          Best {bestScore}
        </div>
      </div>

      <Camera3DDock
        mode={cameraMode}
        onModeChange={(m) => {
          playMoveFx(muted);
          setCameraMode(m);
        }}
        onReset360={resetCamera360}
        accent="#06b6d4"
        accentText="#0f172a"
      />

      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-cyan-300 mb-1">
              Real 3D · 360° Underwater Ocean
            </span>
            <h3 className="font-display text-lg font-bold">Hungry Shark 3D</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag screen to spin 360° underwater! Arrow/WASD swim &amp; dive, Space to Lunge. Dodge red sea mines!
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-extrabold text-sm hover:bg-cyan-300 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Dive In 3D</span>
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
            <h3 className="font-display text-2xl font-bold text-rose-400">Mine Hit!</h3>
            <p className="text-xs text-white/75 mt-1">
              Score: <strong className="text-cyan-300 font-mono-num">{hud.score}</strong> · Fish:{' '}
              <strong className="text-amber-300 font-mono-num">{hud.eaten}</strong>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-extrabold text-sm hover:bg-cyan-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Swim Again</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
