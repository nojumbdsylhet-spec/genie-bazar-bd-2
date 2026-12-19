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

const LANE_XS = [-3.0, 0, 3.0];

function buildDinoModel(): {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  tail: THREE.Object3D;
} {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.72 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 2.0), skinMat);
  body.position.set(0, 1.65, 0);
  body.castShadow = true;
  group.add(body);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 1.7), bellyMat);
  belly.position.set(0, 1.1, 0);
  group.add(belly);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.75), skinMat);
  neck.position.set(0, 2.3, -0.95);
  neck.rotation.x = 0.25;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.72, 1.35), skinMat);
  head.position.set(0, 2.75, -1.45);
  head.castShadow = true;
  group.add(head);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
    eye.position.set(s * 0.42, 2.88, -1.72);
    group.add(eye);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 1.7, 1.0);
  const tMesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.3, 6), skinMat);
  tMesh.rotation.x = Math.PI / 2;
  tMesh.position.z = 1.1;
  tail.add(tMesh);
  group.add(tail);

  const mkLeg = (x: number) => {
    const p = new THREE.Group();
    p.position.set(x, 1.25, 0.1);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 0.55), skinMat);
    l.position.y = -0.62;
    l.castShadow = true;
    p.add(l);
    return p;
  };
  const leftLeg = mkLeg(-0.46);
  const rightLeg = mkLeg(0.46);
  group.add(leftLeg, rightLeg);

  return { group, leftLeg, rightLeg, tail };
}

export function DinoSurvivor3DGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({ score: 0, dist: 0 });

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

  const orbitRef = useRef(createOrbitState(0.18, 0.28, 12));
  const simRef = useRef({
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    speed: 22,
    dist: 0,
    score: 0,
    startTime: 0,
    resetSignal: false,
  });

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.lane = 1;
    s.x = 0;
    s.y = 0;
    s.vy = 0;
    s.speed = 22;
    s.dist = 0;
    s.score = 0;
    s.startTime = Date.now();
    s.resetSignal = true;
    orbitRef.current.targetYaw = 0.18;
    orbitRef.current.targetPitch = 0.28;
    orbitRef.current.targetDistance = 12;
    setHud({ score: 0, dist: 0 });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0.18;
    orbitRef.current.targetPitch = 0.28;
    orbitRef.current.targetDistance = 12;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        if (statusRef.current === 'playing') e.preventDefault();
      }
      if (e.repeat || statusRef.current !== 'playing') return;
      const s = simRef.current;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        s.lane = Math.max(0, s.lane - 1);
        playMoveFx(mutedRef.current);
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        s.lane = Math.min(2, s.lane + 1);
        playMoveFx(mutedRef.current);
      }
      if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') && s.y <= 0.05) {
        s.vy = 14.8;
        playScoreFx(mutedRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createGameRenderer(container, {
      fov: 60,
      fogColor: 0xfdba74,
      fogNear: 48,
      fogFar: 210,
      exposure: 1.12,
    });
    const { renderer, scene, camera, isSoftwareGl } = bundle;

    scene.add(
      createSkyDome('#9a3412', '#fdba74', '#fef3c7', new THREE.Vector3(-0.35, 0.28, -0.88))
    );
    const sun = addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xfed7aa,
      groundColor: 0x78350f,
      sunColor: 0xffedd5,
      sunIntensity: 2.2,
      hemiIntensity: 0.95,
      sunPos: [-28, 42, -20],
      shadowRange: 30,
    });

    // Desert canyon floor & stone path
    const sand = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 320),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.95 })
    );
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(0, -0.05, -80);
    sand.receiveShadow = true;
    scene.add(sand);

    const track = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 300),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.92 })
    );
    track.rotation.x = -Math.PI / 2;
    track.position.set(0, 0, -80);
    track.receiveShadow = true;
    scene.add(track);

    // Mesas & volcanoes on horizon
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.94, flatShading: true });
    const props: { mesh: THREE.Object3D; z: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const mesa = new THREE.Mesh(
        new THREE.ConeGeometry(8 + (i % 4) * 5, 12 + (i % 3) * 10, 6),
        rockMat
      );
      const z = -i * 18 + 20;
      mesa.position.set(side * (20 + (i % 3) * 12), 4, z);
      scene.add(mesa);
      props.push({ mesh: mesa, z });
    }

    // Player Dino
    const dino = buildDinoModel();
    scene.add(dino.group);

    // Obstacles (cacti & volcanic boulders)
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.9, flatShading: true });
    const obstacles: { mesh: THREE.Group; lane: number; z: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      if (i % 2 === 0) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 2.3, 8), cactusMat);
        stem.position.y = 1.15;
        stem.castShadow = !isSoftwareGl;
        g.add(stem);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.3, 8), cactusMat);
        arm.rotation.z = Math.PI / 2;
        arm.position.set(0.45, 1.35, 0);
        g.add(arm);
      } else {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), boulderMat);
        rock.position.y = 0.9;
        rock.castShadow = !isSoftwareGl;
        g.add(rock);
      }
      const lane = i % 3;
      const z = -34 - i * 28;
      g.position.set(LANE_XS[lane], 0, z);
      scene.add(g);
      obstacles.push({ mesh: g, lane, z });
    }

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: 0.1,
      maxPitch: 1.2,
      minDistance: 7,
      maxDistance: 24,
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

      if (s.resetSignal) {
        s.resetSignal = false;
        obstacles.forEach((ob, i) => {
          ob.lane = (i * 2) % 3;
          ob.z = -38 - i * 28;
          ob.mesh.position.set(LANE_XS[ob.lane], 0, ob.z);
        });
      }

      const active = st === 'playing';
      const cruising = st === 'idle';
      const worldSpeed = active ? s.speed : cruising ? 12 : 0;

      if (active) {
        s.speed = Math.min(38, 22 + s.dist * 0.015);
        s.dist += worldSpeed * dt;
        s.score += worldSpeed * dt * 1.15;
        s.x = THREE.MathUtils.lerp(s.x, LANE_XS[s.lane], dt * 12);
        s.vy -= 35 * dt;
        s.y += s.vy * dt;
        if (s.y <= 0) {
          s.y = 0;
          s.vy = 0;
        }
      }

      // Animate Dino
      const runCycle = elapsed * (active ? worldSpeed * 0.6 : 10);
      dino.group.position.set(s.x, s.y, 0);
      dino.leftLeg.rotation.x = Math.sin(runCycle) * 0.75;
      dino.rightLeg.rotation.x = -Math.sin(runCycle) * 0.75;
      dino.tail.rotation.y = Math.sin(runCycle * 0.5) * 0.28;

      for (const p of props) {
        p.z += worldSpeed * dt;
        if (p.z > 32) p.z -= 288;
        p.mesh.position.z = p.z;
      }

      for (const ob of obstacles) {
        ob.z += worldSpeed * dt;
        if (ob.z > 18) {
          ob.z = -150 - Math.random() * 25;
          ob.lane = Math.floor(Math.random() * 3);
          ob.mesh.position.x = LANE_XS[ob.lane];
        }
        ob.mesh.position.z = ob.z;
        if (active && Math.abs(ob.z) < 1.3 && Math.abs(LANE_XS[ob.lane] - s.x) < 1.25 && s.y < 1.55) {
          const finalScore = Math.round(s.score);
          playGameOverFx(mutedRef.current);
          setStatus('crashed');
          setHud({ score: finalScore, dist: Math.round(s.dist) });
          onGameEndRef.current(
            finalScore,
            Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
            false
          );
          return;
        }
      }

      sun.target.position.set(s.x, 0, -10);
      sun.target.updateMatrixWorld();

      const mode = cameraModeRef.current;
      if (cruising && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.3;
        orb.targetPitch = 0.28;
        orb.targetDistance = 10.5;
      } else if (mode === 'chase' && !orb.dragging && performance.now() - orb.lastDragTime > 1800) {
        orb.targetYaw = THREE.MathUtils.lerp(orb.targetYaw, 0.18, dt * 1.4);
      }

      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 6);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 6);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 6);

      if (mode === 'cockpit' && active) {
        camPos.set(s.x, s.y + 3.0, -1.6);
        lookTarget.set(s.x, s.y + 1.8, -24);
      } else if (mode === 'overhead' && active) {
        camPos.set(s.x, 22, 10);
        lookTarget.set(s.x, 0, -8);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(
          s.x + Math.sin(orb.yaw) * horiz,
          Math.max(1.8, 2.0 + vert),
          Math.cos(orb.yaw) * horiz
        );
        lookTarget.set(s.x, s.y + 1.6, -2);
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);
      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.12 && active) {
        hudTimer = 0;
        setHud({ score: Math.round(s.score), dist: Math.round(s.dist) });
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
          <span>Score <strong className="font-mono-num text-lime-300">{hud.score}</strong></span>
          <span className="text-white/30">|</span>
          <span><strong className="font-mono-num text-amber-300">{hud.dist}m</strong></span>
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
        accent="#a3e635"
        accentText="#0f172a"
      />

      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-lime-300 mb-1">
              Real 3D · 360° Prehistoric Run
            </span>
            <h3 className="font-display text-lg font-bold">Dino Survivor 3D</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag screen to spin 360°! Left/Right change lane, Up/Space jump over cacti &amp; boulders.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-lime-400 text-slate-950 font-extrabold text-sm hover:bg-lime-300 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Survival</span>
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
            <h3 className="font-display text-2xl font-bold text-rose-400">Extinct!</h3>
            <p className="text-xs text-white/75 mt-1">
              Score: <strong className="text-lime-300 font-mono-num">{hud.score}</strong> · {hud.dist}m
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-lime-400 text-slate-950 font-extrabold text-sm hover:bg-lime-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Survive Again</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
