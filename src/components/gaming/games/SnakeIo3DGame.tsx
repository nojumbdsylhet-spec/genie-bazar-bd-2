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
  buildTreeModel,
  createFrameLoop,
  createGameRenderer,
  createGrassTexture,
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

const ARENA_RADIUS = 38;
const MAX_SEGMENTS = 65;

interface OrbSlot {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  value: number;
}

interface AiWorm {
  color: number;
  x: number;
  z: number;
  angle: number;
  turnTimer: number;
  segments: THREE.Mesh[];
  trail: { x: number; z: number }[];
}

export function SnakeIo3DGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({ score: 0, length: 12, boostPct: 100 });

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

  const orbitRef = useRef(createOrbitState(0, 0.56, 15));
  const simRef = useRef({
    x: 0,
    z: 0,
    angle: 0,
    length: 12,
    score: 0,
    boost: 100,
    speed: 9.5,
    startTime: 0,
    keys: { left: false, right: false, up: false, down: false, boost: false },
    trail: [] as { x: number; z: number }[],
    resetSignal: false,
  });

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.x = 0;
    s.z = 0;
    s.angle = 0;
    s.length = 12;
    s.score = 0;
    s.boost = 100;
    s.speed = 9.5;
    s.startTime = Date.now();
    s.trail = [];
    for (let i = 0; i < MAX_SEGMENTS * 4; i++) {
      s.trail.push({ x: 0, z: i * 0.14 });
    }
    s.resetSignal = true;
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.56;
    orbitRef.current.targetDistance = 15;
    setHud({ score: 0, length: 12, boostPct: 100 });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.56;
    orbitRef.current.targetDistance = 15;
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
      if (e.key === ' ') k.boost = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = simRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') k.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') k.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') k.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') k.down = false;
      if (e.key === ' ') k.boost = false;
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
      fov: 58,
      fogColor: 0xbae6fd,
      fogNear: 55,
      fogFar: 185,
      exposure: 1.08,
    });
    const { renderer, scene, camera, isSoftwareGl, maxAnisotropy } = bundle;

    scene.add(createSkyDome('#0284c7', '#bae6fd', '#dcfce7'));
    const sun = addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xbae6fd,
      groundColor: 0x166534,
      sunIntensity: 2.1,
      hemiIntensity: 1.05,
      sunPos: [30, 50, 26],
      shadowRange: 42,
    });

    // Circular lush meadow arena
    const grassTex = createGrassTexture(maxAnisotropy, 12, 12, 'meadow');
    const arenaFloor = new THREE.Mesh(
      new THREE.CircleGeometry(ARENA_RADIUS + 4, 48),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 })
    );
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.receiveShadow = true;
    scene.add(arenaFloor);

    // Outer wooden fence rim & trees
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_RADIUS + 0.6, 0.55, 10, 64),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.45;
    scene.add(rim);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_RADIUS, 0.14, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.85;
    scene.add(glowRing);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tree = buildTreeModel(i % 2 === 0 ? 'city' : 'pine');
      tree.position.set(
        Math.cos(a) * (ARENA_RADIUS + 5.2),
        0,
        Math.sin(a) * (ARENA_RADIUS + 5.2)
      );
      tree.scale.setScalar(1.1 + (i % 3) * 0.25);
      scene.add(tree);
    }

    // Player articulated 3D worm head + body pool
    const headGroup = new THREE.Group();
    const headMat = new THREE.MeshPhysicalMaterial({
      color: 0x22c55e,
      roughness: 0.28,
      metalness: 0.15,
      clearcoat: 0.85,
    });
    const bodyMatAlt = new THREE.MeshPhysicalMaterial({
      color: 0x16a34a,
      roughness: 0.3,
      metalness: 0.15,
      clearcoat: 0.75,
    });
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.76, 18, 14), headMat);
    headMesh.castShadow = !isSoftwareGl;
    headGroup.add(headMesh);
    // Expressive eyes
    const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    for (const s of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), eyeWhite);
      ew.position.set(s * 0.36, 0.28, -0.58);
      headGroup.add(ew);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), pupilMat);
      pu.position.set(s * 0.36, 0.3, -0.74);
      headGroup.add(pu);
    }
    // Small golden crown
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.42, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.25 })
    );
    crown.position.set(0, 0.82, 0.05);
    headGroup.add(crown);
    headGroup.position.y = 0.76;
    scene.add(headGroup);

    const segGeo = new THREE.SphereGeometry(0.64, 14, 12);
    const playerSegs: THREE.Mesh[] = [];
    for (let i = 0; i < MAX_SEGMENTS; i++) {
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? bodyMatAlt : headMat);
      seg.position.set(0, 0.64, i * 0.6);
      seg.visible = i < 12;
      seg.castShadow = !isSoftwareGl;
      scene.add(seg);
      playerSegs.push(seg);
    }

    // AI rival worms
    const aiPalette = [0xf43f5e, 0x3b82f6, 0xf59e0b, 0xa855f7];
    const aiWorms: AiWorm[] = [];
    for (let w = 0; w < 4; w++) {
      const c = aiPalette[w];
      const mat = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, clearcoat: 0.7 });
      const segs: THREE.Mesh[] = [];
      const sx = Math.cos((w / 4) * Math.PI * 2) * 18;
      const sz = Math.sin((w / 4) * Math.PI * 2) * 18;
      const trail: { x: number; z: number }[] = [];
      for (let i = 0; i < 60; i++) trail.push({ x: sx, z: sz + i * 0.16 });
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(i === 0 ? 0.72 : 0.58, 12, 10), mat);
        m.position.set(sx, 0.62, sz + i * 0.6);
        m.castShadow = !isSoftwareGl;
        scene.add(m);
        segs.push(m);
      }
      aiWorms.push({ color: c, x: sx, z: sz, angle: Math.random() * Math.PI * 2, turnTimer: 2, segments: segs, trail });
    }

    // Glowing food orbs
    const orbColors = [0xfbbf24, 0xf43f5e, 0x38bdf8, 0xa3e635, 0xe879f9];
    const orbGeo = new THREE.SphereGeometry(0.42, 12, 10);
    const orbs: OrbSlot[] = [];
    const spawnOrbPos = () => {
      const r = Math.sqrt(Math.random()) * (ARENA_RADIUS - 3.5);
      const a = Math.random() * Math.PI * 2;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r };
    };
    for (let i = 0; i < 36; i++) {
      const p = spawnOrbPos();
      const c = orbColors[i % orbColors.length];
      const mesh = new THREE.Mesh(
        orbGeo,
        new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.65, roughness: 0.2 })
      );
      mesh.position.set(p.x, 0.52, p.z);
      scene.add(mesh);
      orbs.push({ mesh, x: p.x, z: p.z, value: 25 });
    }

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: 0.14,
      maxPitch: 1.32,
      minDistance: 7.5,
      maxDistance: 32,
    });

    const ro = new ResizeObserver(() => bundle.resize());
    ro.observe(container);

    // Pre-fill initial trail
    for (let i = 0; i < MAX_SEGMENTS * 4; i++) {
      simRef.current.trail.push({ x: 0, z: i * 0.14 });
    }

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let hudTimer = 0;

    const loop = createFrameLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      const s = simRef.current;
      const orb = orbitRef.current;
      const st = statusRef.current;

      if (s.resetSignal) {
        s.resetSignal = false;
        aiWorms.forEach((aw, idx) => {
          aw.x = Math.cos((idx / 4) * Math.PI * 2) * 18;
          aw.z = Math.sin((idx / 4) * Math.PI * 2) * 18;
          aw.angle = Math.random() * Math.PI * 2;
        });
      }

      const active = st === 'playing';
      const cruising = st === 'idle';

      if (active) {
        const turnInput = (s.keys.left ? 1 : 0) - (s.keys.right ? 1 : 0);
        s.angle += turnInput * 3.1 * dt;
        const boosting = s.keys.boost && s.boost > 5;
        if (boosting) s.boost = Math.max(0, s.boost - dt * 34);
        else s.boost = Math.min(100, s.boost + dt * 12);

        s.speed = boosting ? 17.5 : 10.2;
        s.x -= Math.sin(s.angle) * s.speed * dt;
        s.z -= Math.cos(s.angle) * s.speed * dt;

        // Boundary collision
        if (Math.hypot(s.x, s.z) >= ARENA_RADIUS - 0.7) {
          const finalScore = Math.round(s.score);
          playGameOverFx(mutedRef.current);
          setStatus('crashed');
          setHud({ score: finalScore, length: s.length, boostPct: Math.round(s.boost) });
          onGameEndRef.current(
            finalScore,
            Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
            false
          );
          return;
        }
      } else if (cruising) {
        s.angle = elapsed * 0.45;
        s.x = Math.cos(elapsed * 0.45) * 9;
        s.z = Math.sin(elapsed * 0.45) * 9;
      }

      // Record player trail
      if (active || cruising) {
        s.trail.unshift({ x: s.x, z: s.z });
        if (s.trail.length > MAX_SEGMENTS * 5) s.trail.pop();
      }

      headGroup.position.set(s.x, 0.76, s.z);
      headGroup.rotation.y = s.angle;
      const spacing = 4;
      for (let i = 0; i < MAX_SEGMENTS; i++) {
        const seg = playerSegs[i];
        if (i < s.length) {
          seg.visible = true;
          const pt = s.trail[Math.min(s.trail.length - 1, (i + 1) * spacing)];
          seg.position.set(pt.x, 0.64 + Math.sin(elapsed * 8 + i * 0.4) * 0.05, pt.z);
          const taper = 1 - (i / MAX_SEGMENTS) * 0.35;
          seg.scale.setScalar(taper);
        } else {
          seg.visible = false;
        }
      }

      // Orbs animation & eat check
      for (const o of orbs) {
        o.mesh.position.y = 0.56 + Math.sin(elapsed * 3.5 + o.x) * 0.16;
        if (active && Math.hypot(o.x - s.x, o.z - s.z) < 1.35) {
          const p = spawnOrbPos();
          o.x = p.x;
          o.z = p.z;
          o.mesh.position.set(p.x, 0.56, p.z);
          s.score += o.value;
          s.length = Math.min(MAX_SEGMENTS, s.length + 1);
          s.boost = Math.min(100, s.boost + 14);
          playScoreFx(mutedRef.current);
        }
      }

      // Update AI worms
      for (const aw of aiWorms) {
        aw.turnTimer -= dt;
        if (aw.turnTimer <= 0) {
          aw.turnTimer = 1 + Math.random() * 2;
          aw.angle += (Math.random() - 0.5) * 1.4;
        }
        if (Math.hypot(aw.x, aw.z) > ARENA_RADIUS - 6) {
          aw.angle = Math.atan2(-aw.x, -aw.z);
        }
        aw.x += Math.sin(aw.angle) * 7.2 * dt;
        aw.z += Math.cos(aw.angle) * 7.2 * dt;
        aw.trail.unshift({ x: aw.x, z: aw.z });
        if (aw.trail.length > 60) aw.trail.pop();
        for (let i = 0; i < aw.segments.length; i++) {
          const pt = aw.trail[Math.min(aw.trail.length - 1, i * 4)];
          aw.segments[i].position.set(pt.x, 0.62, pt.z);
          if (active && i > 0 && Math.hypot(pt.x - s.x, pt.z - s.z) < 1.15) {
            const finalScore = Math.round(s.score);
            playGameOverFx(mutedRef.current);
            setStatus('crashed');
            setHud({ score: finalScore, length: s.length, boostPct: Math.round(s.boost) });
            onGameEndRef.current(
              finalScore,
              Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
              false
            );
            return;
          }
        }
      }

      sun.target.position.set(s.x, 0, s.z);
      sun.target.updateMatrixWorld();

      // 360° Camera
      const mode = cameraModeRef.current;
      if (cruising && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.28;
        orb.targetPitch = 0.52;
        orb.targetDistance = 16;
      } else if (mode === 'chase' && !orb.dragging && performance.now() - orb.lastDragTime > 1800) {
        orb.targetYaw = THREE.MathUtils.lerp(orb.targetYaw, s.angle, dt * 1.4);
      }

      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 6);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 6);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 6);

      if (mode === 'cockpit' && active) {
        camPos.set(s.x, 1.85, s.z);
        lookTarget.set(s.x - Math.sin(s.angle) * 14, 1.0, s.z - Math.cos(s.angle) * 14);
      } else if (mode === 'overhead' && active) {
        camPos.set(s.x, 30, s.z + 6);
        lookTarget.set(s.x, 0, s.z);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(
          s.x + Math.sin(orb.yaw) * horiz,
          Math.max(2, vert + 2.2),
          s.z + Math.cos(orb.yaw) * horiz
        );
        lookTarget.set(s.x, 0.8, s.z);
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.12 && active) {
        hudTimer = 0;
        setHud({
          score: Math.round(s.score),
          length: s.length,
          boostPct: Math.round(s.boost),
        });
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
    <div className="relative w-full h-[64vh] min-h-[420px] max-h-[680px] rounded-2xl overflow-hidden bg-slate-900 border border-white/15 shadow-2xl select-none">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2 text-white">
        <div
          className="flex items-center gap-3 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          <span>Score <strong className="font-mono-num text-emerald-300">{hud.score}</strong></span>
          <span className="text-white/30">|</span>
          <span>Length <strong className="font-mono-num text-amber-300">{hud.length}</strong></span>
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
        accent="#22c55e"
        accentText="#0f172a"
      />

      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-emerald-300 mb-1">
              Real 3D · 360° Arena
            </span>
            <h3 className="font-display text-lg font-bold">Snake.io 3D Slither</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag screen to spin 360°! Arrow/WASD or Touch buttons to steer, Space to Boost &amp; eat glowing orbs.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-sm hover:bg-emerald-300 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Slither</span>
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
            <h3 className="font-display text-2xl font-bold text-rose-400">Slither Ended!</h3>
            <p className="text-xs text-white/75 mt-1">
              Score: <strong className="text-emerald-300 font-mono-num">{hud.score}</strong> · Length:{' '}
              <strong className="text-amber-300 font-mono-num">{hud.length}</strong>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-sm hover:bg-emerald-300 transition-colors cursor-pointer"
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
