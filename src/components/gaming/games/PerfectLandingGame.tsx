import { PlaneLanding, Play, RotateCcw } from 'lucide-react';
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
  buildPlaneModel,
  buildTreeModel,
  createFrameLoop,
  createGameRenderer,
  createGrassTexture,
  createOrbitState,
  createRunwayTexture,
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

const RUNWAY_START_Z = -48;
const RUNWAY_LENGTH = 92;
const RUNWAY_HALF_WIDTH = 9;

export function PerfectLandingGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'landed' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({
    score: 0,
    level: 1,
    altM: 28,
    speedKts: 112,
    sinkRate: 0,
    distM: 120,
    message: '',
  });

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

  const orbitRef = useRef(createOrbitState(0, 0.24, 15));
  const simRef = useRef({
    x: 0,
    y: 22,
    z: 96,
    pitch: -0.05,
    roll: 0,
    vx: 0,
    vy: -1.8,
    speed: 22,
    score: 0,
    level: 1,
    windX: 0,
    startTime: 0,
    keys: { left: false, right: false, up: false, down: false },
  });

  const launchLevel = useCallback((lvl: number, carryScore: number) => {
    const s = simRef.current;
    s.level = lvl;
    s.score = carryScore;
    s.x = (lvl % 2 === 0 ? 1 : -1) * Math.min(8, (lvl - 1) * 2.2);
    s.y = 20 + Math.min(8, (lvl - 1) * 1.5);
    s.z = 96;
    s.pitch = -0.05;
    s.roll = 0;
    s.vx = 0;
    s.vy = -1.6;
    s.speed = 20 + Math.min(10, (lvl - 1) * 1.8);
    s.windX = lvl === 1 ? 0 : (Math.random() - 0.5) * Math.min(4.2, lvl * 0.9);
    s.startTime = lvl === 1 ? Date.now() : s.startTime;
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.24;
    orbitRef.current.targetDistance = 15;
    setHud({
      score: Math.round(carryScore),
      level: lvl,
      altM: Math.round(s.y * 1.4),
      speedKts: Math.round(s.speed * 5.2),
      sinkRate: Math.round(Math.abs(s.vy) * 10) / 10,
      distM: Math.max(0, Math.round(s.z - RUNWAY_START_Z + 44)),
      message:
        lvl === 1
          ? 'Line up with runway 27 & flare gently!'
          : `Level ${lvl} · Crosswind ${s.windX > 0 ? '→' : '←'} ${Math.abs(s.windX).toFixed(1)} kt`,
    });
    setStatus('playing');
  }, []);

  const startNewGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    launchLevel(1, 0);
    onGameStartRef.current();
  }, [launchLevel]);

  const nextLevel = useCallback(() => {
    playScoreFx(mutedRef.current);
    launchLevel(simRef.current.level + 1, simRef.current.score);
  }, [launchLevel]);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.24;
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
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = simRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') k.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') k.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') k.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') k.down = false;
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
      fogNear: 75,
      fogFar: 290,
      exposure: 1.08,
    });
    const { renderer, scene, camera, isSoftwareGl, maxAnisotropy } = bundle;

    scene.add(
      createSkyDome('#0369a1', '#bae6fd', '#f1f5f9', new THREE.Vector3(0.42, 0.36, -0.84))
    );
    const sun = addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xbae6fd,
      groundColor: 0x365314,
      sunIntensity: 2.15,
      hemiIntensity: 1.0,
      sunPos: [45, 65, 30],
      shadowRange: 48,
    });

    // Valley terrain
    const grassTex = createGrassTexture(maxAnisotropy, 24, 24, 'valley');
    const terrain = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94 })
    );
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = -0.05;
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Airport Runway 27 / 09
    const runwayTex = createRunwayTexture(maxAnisotropy);
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(RUNWAY_HALF_WIDTH * 2, RUNWAY_LENGTH),
      new THREE.MeshStandardMaterial({ map: runwayTex, roughness: 0.78, metalness: 0.05 })
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(0, 0.02, RUNWAY_START_Z + RUNWAY_LENGTH / 2);
    runway.receiveShadow = true;
    scene.add(runway);

    // Runway edge lights + approach beacons
    const edgeLightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (let z = RUNWAY_START_Z; z <= RUNWAY_START_Z + RUNWAY_LENGTH; z += 9) {
      for (const side of [-1, 1]) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 8, 8),
          z === RUNWAY_START_Z + RUNWAY_LENGTH
            ? greenLightMat
            : z === RUNWAY_START_Z
            ? redLightMat
            : edgeLightMat
        );
        bulb.position.set(side * (RUNWAY_HALF_WIDTH + 0.6), 0.35, z);
        scene.add(bulb);
      }
    }

    // Approach guide lights leading up to threshold
    for (let i = 1; i <= 5; i++) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.25, 0.45),
        new THREE.MeshBasicMaterial({ color: i <= 2 ? 0x22c55e : 0xfde047 })
      );
      bar.position.set(0, 0.25, RUNWAY_START_Z + RUNWAY_LENGTH + i * 10);
      scene.add(bar);
    }

    // Airport Hangar & Air Traffic Control Tower
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.35 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, clearcoat: 1 });

    const tower = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 16, 3.2), wallMat);
    shaft.position.y = 8;
    shaft.castShadow = !isSoftwareGl;
    tower.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.5, 3.2, 8), glassMat);
    cab.position.y = 17.6;
    tower.add(cab);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.6, 8), roofMat);
    cap.position.y = 19.4;
    tower.add(cap);
    tower.position.set(22, 0, -12);
    scene.add(tower);

    for (const hz of [-32, -6]) {
      const hangar = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 15), wallMat);
      body.position.y = 3;
      body.castShadow = !isSoftwareGl;
      hangar.add(body);
      const hRoof = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.8, 15.8), roofMat);
      hRoof.position.y = 6.2;
      hangar.add(hRoof);
      hangar.position.set(-24, 0, hz);
      scene.add(hangar);
    }

    // Pine forests & mountains surrounding valley
    const mtnMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.94,
      flatShading: true,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const dist = 128 + (i % 3) * 22;
      const h = 34 + (i % 4) * 14;
      const r = 28 + (i % 3) * 10;
      const mtn = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mtnMat);
      cone.position.y = h / 2 - 2;
      mtn.add(cone);
      const snow = new THREE.Mesh(new THREE.ConeGeometry(r * 0.34, h * 0.32, 7), snowMat);
      snow.position.y = h - h * 0.16 - 2;
      mtn.add(snow);
      mtn.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      scene.add(mtn);
    }

    for (let i = 0; i < 20; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tree = buildTreeModel('pine');
      tree.position.set(side * (24 + (i % 5) * 9), 0, -68 + i * 9);
      tree.scale.setScalar(1.3 + (i % 3) * 0.35);
      scene.add(tree);
    }

    // Fluffy 3D clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const clouds: THREE.Group[] = [];
    for (let i = 0; i < 10; i++) {
      const c = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(4 + (p % 2) * 2, 10, 8), cloudMat);
        puff.position.set((p - 1) * 4.2, p === 1 ? 1.4 : 0, 0);
        c.add(puff);
      }
      c.position.set((i - 4.5) * 28, 42 + (i % 3) * 8, -95 + (i % 4) * 58);
      scene.add(c);
      clouds.push(c);
    }

    // Player Aircraft
    const plane = buildPlaneModel();
    plane.group.position.set(0, 14, 24);
    scene.add(plane.group);

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: 0.08,
      maxPitch: 1.25,
      minDistance: 8,
      maxDistance: 32,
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

      // Spin propeller
      plane.propeller.rotation.z += dt * (active ? 36 : cruising ? 28 : 4);

      // Drift clouds slowly
      for (const c of clouds) {
        c.position.x += dt * 1.4;
        if (c.position.x > 165) c.position.x = -165;
      }

      if (active) {
        const rollInput = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
        const pitchInput = (s.keys.down ? 1 : 0) - (s.keys.up ? 1 : 0);

        s.roll = THREE.MathUtils.lerp(s.roll, -rollInput * 0.42, dt * 4.5);
        s.pitch = THREE.MathUtils.lerp(s.pitch, pitchInput * 0.24 - 0.03, dt * 4.0);

        s.vx = THREE.MathUtils.lerp(s.vx, -s.roll * 26 + s.windX, dt * 3.2);
        s.vy = THREE.MathUtils.lerp(s.vy, s.pitch * 18 - 1.9, dt * 3.4);

        s.x = THREE.MathUtils.clamp(s.x + s.vx * dt, -52, 52);
        s.y += s.vy * dt;
        s.z -= s.speed * dt;

        // Touchdown check
        if (s.y <= 1.02) {
          s.y = 1.02;
          const onRunwayX = Math.abs(s.x) <= RUNWAY_HALF_WIDTH - 0.5;
          const onRunwayZ = s.z >= RUNWAY_START_Z && s.z <= RUNWAY_START_Z + RUNWAY_LENGTH;
          const gentleSink = Math.abs(s.vy) <= 5.2;
          const wingsLevel = Math.abs(s.roll) <= 0.3;

          if (onRunwayX && onRunwayZ && gentleSink && wingsLevel) {
            const centerBonus = Math.round(Math.max(0, 1 - Math.abs(s.x) / RUNWAY_HALF_WIDTH) * 150);
            const smoothBonus = Math.round(Math.max(0, 5.2 - Math.abs(s.vy)) * 35);
            const gained = 200 + centerBonus + smoothBonus + s.level * 50;
            s.score += gained;
            playWinFx(mutedRef.current);
            setStatus('landed');
            setHud({
              score: Math.round(s.score),
              level: s.level,
              altM: 0,
              speedKts: Math.round(s.speed * 3),
              sinkRate: Math.round(Math.abs(s.vy) * 10) / 10,
              distM: 0,
              message: `Perfect Touchdown! +${gained} pts`,
            });
            onGameEndRef.current(
              Math.round(s.score),
              Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
              true
            );
            return;
          } else {
            const reason = !onRunwayX || !onRunwayZ
              ? 'Missed the runway!'
              : !gentleSink
              ? 'Touchdown too hard! Flare gently (Up/Down).'
              : 'Wings not level on touchdown!';
            playGameOverFx(mutedRef.current);
            setStatus('crashed');
            setHud({
              score: Math.round(s.score),
              level: s.level,
              altM: 0,
              speedKts: 0,
              sinkRate: Math.round(Math.abs(s.vy) * 10) / 10,
              distM: 0,
              message: reason,
            });
            onGameEndRef.current(
              Math.round(s.score),
              Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
              false
            );
            return;
          }
        }

        // Overshot far end
        if (s.z < RUNWAY_START_Z - 26) {
          playGameOverFx(mutedRef.current);
          setStatus('crashed');
          setHud({
            score: Math.round(s.score),
            level: s.level,
            altM: Math.round(s.y * 1.4),
            speedKts: 0,
            sinkRate: 0,
            distM: 0,
            message: 'Overshot the runway!',
          });
          onGameEndRef.current(
            Math.round(s.score),
            Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
            false
          );
          return;
        }
      } else if (cruising) {
        s.x = Math.sin(elapsed * 0.45) * 4;
        s.y = 14 + Math.sin(elapsed * 0.8) * 1.2;
        s.z = 16;
        s.roll = -Math.cos(elapsed * 0.45) * 0.14;
        s.pitch = Math.cos(elapsed * 0.8) * 0.04;
      }

      plane.group.position.set(s.x, s.y, s.z);
      plane.group.rotation.z = s.roll;
      plane.group.rotation.x = s.pitch;

      sun.target.position.set(s.x, 0, s.z);
      sun.target.updateMatrixWorld();

      // 360° Camera
      const mode = cameraModeRef.current;
      if (cruising && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.3;
        orb.targetPitch = 0.24;
        orb.targetDistance = 13.5;
      } else if (mode === 'chase' && !orb.dragging && performance.now() - orb.lastDragTime > 1800) {
        orb.targetYaw = THREE.MathUtils.lerp(orb.targetYaw, 0, dt * 1.6);
        orb.targetPitch = THREE.MathUtils.lerp(orb.targetPitch, 0.24, dt * 1.6);
        orb.targetDistance = THREE.MathUtils.lerp(orb.targetDistance, 15, dt * 1.6);
      }

      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 6);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 6);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 6);

      if (mode === 'cockpit' && active) {
        camPos.set(s.x, s.y + 0.9, s.z - 0.8);
        lookTarget.set(
          s.x + Math.sin(orb.yaw) * 24,
          Math.max(0, s.y + s.pitch * 30 - 3),
          s.z - 42
        );
      } else if (mode === 'overhead' && active) {
        camPos.set(s.x, s.y + 34, s.z + 10);
        lookTarget.set(s.x, 0, s.z - 16);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(
          s.x + Math.sin(orb.yaw) * horiz,
          Math.max(1.8, s.y + 1.2 + vert),
          s.z + Math.cos(orb.yaw) * horiz
        );
        lookTarget.set(s.x, s.y, s.z - 6);
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.12 && active) {
        hudTimer = 0;
        setHud((prev) => ({
          ...prev,
          score: Math.round(s.score),
          level: s.level,
          altM: Math.max(0, Math.round(s.y * 1.4)),
          speedKts: Math.round(s.speed * 5.2),
          sinkRate: Math.round(Math.abs(s.vy) * 10) / 10,
          distM: Math.max(0, Math.round(s.z - (RUNWAY_START_Z + RUNWAY_LENGTH / 2))),
        }));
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
          <span>ALT <strong className="font-mono-num text-sky-300">{hud.altM}m</strong></span>
          <span className="text-white/30">|</span>
          <span>LVL <strong className="font-mono-num text-amber-300">{hud.level}</strong></span>
          <span className="text-white/30">|</span>
          <span>Score <strong className="font-mono-num text-emerald-300">{hud.score}</strong></span>
        </div>

        <div
          className="flex items-center gap-2 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold text-amber-300 font-mono-num"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          Best {bestScore}
        </div>
      </div>

      {status === 'playing' && hud.message ? (
        <div
          className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-lg text-[11px] font-bold text-sky-200 border border-sky-400/35 whitespace-nowrap"
          style={{ backgroundColor: 'rgba(15,23,42,0.86)' }}
        >
          {hud.message}
        </div>
      ) : null}

      <Camera3DDock
        mode={cameraMode}
        onModeChange={(m) => {
          playMoveFx(muted);
          setCameraMode(m);
        }}
        onReset360={resetCamera360}
        accent="#38bdf8"
        accentText="#0f172a"
      />

      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-sky-300 mb-1">
              Real 3D · 360° Camera
            </span>
            <h3 className="font-display text-lg font-bold">Perfect Landing 3D</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag screen to spin 360°. Arrow/WASD or Touch buttons: Left/Right bank, Up/Down pitch onto runway 27.
            </p>
            <button
              type="button"
              onClick={startNewGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-400 text-slate-950 font-extrabold text-sm hover:bg-sky-300 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Flight</span>
            </button>
          </div>
        </div>
      ) : null}

      {status === 'landed' || status === 'crashed' ? (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(2,6,23,0.72)' }}
        >
          <div
            className="rounded-2xl border border-white/25 p-6 text-center text-white max-w-xs w-full shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.95)' }}
          >
            <PlaneLanding
              className={`w-10 h-10 mx-auto mb-2 ${
                status === 'landed' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            />
            <h3
              className={`font-display text-2xl font-bold ${
                status === 'landed' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {status === 'landed' ? 'Perfect Landing!' : 'Hard Crash'}
            </h3>
            <p className="text-xs text-white/80 mt-1">{hud.message}</p>
            <p className="text-xs text-white/70 mt-1">
              Score: <strong className="text-amber-300 font-mono-num">{hud.score}</strong>
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {status === 'landed' ? (
                <button
                  type="button"
                  onClick={nextLevel}
                  className="w-full py-2.5 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-sm hover:bg-emerald-300 transition-colors cursor-pointer"
                >
                  Next Approach (Level {hud.level + 1})
                </button>
              ) : null}
              <button
                type="button"
                onClick={startNewGame}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-400 text-slate-950 font-extrabold text-sm hover:bg-sky-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Fly Again</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
