import { Flame, Play, RotateCcw } from 'lucide-react';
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
  buildSportsCarModel,
  buildTrafficCarModel,
  buildTreeModel,
  createAsphaltTexture,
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

const LANE_XS = [-5.4, -1.8, 1.8, 5.4];

interface RivalSlot {
  mesh: THREE.Group;
  lane: number;
  z: number;
  speed: number;
}

interface CoinSlot {
  mesh: THREE.Mesh;
  lane: number;
  z: number;
  collected: boolean;
}

interface ScenerySlot {
  mesh: THREE.Group;
  z: number;
}

export function CarRacing3DGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({
    score: 0,
    speedKmh: 120,
    nitroPct: 100,
    coins: 0,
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

  const orbitRef = useRef(createOrbitState(0, 0.25, 10.5));
  const simRef = useRef({
    carX: -1.8,
    targetX: -1.8,
    tilt: 0,
    speed: 38,
    score: 0,
    coins: 0,
    nitro: 100,
    nitroActive: false,
    startTime: 0,
    keys: { left: false, right: false, up: false, down: false, nitro: false },
    resetSignal: false,
  });

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.carX = -1.8;
    s.targetX = -1.8;
    s.tilt = 0;
    s.speed = 38;
    s.score = 0;
    s.coins = 0;
    s.nitro = 100;
    s.nitroActive = false;
    s.startTime = Date.now();
    s.resetSignal = true;
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.25;
    orbitRef.current.targetDistance = 10.5;
    setHud({ score: 0, speedKmh: 135, nitroPct: 100, coins: 0 });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.25;
    orbitRef.current.targetDistance = 10.5;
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
      if (e.key === ' ' || e.key === 'Shift') k.nitro = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = simRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') k.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') k.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') k.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') k.down = false;
      if (e.key === ' ' || e.key === 'Shift') k.nitro = false;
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
      fov: 62,
      fogColor: 0xfde68a,
      fogNear: 55,
      fogFar: 230,
      exposure: 1.12,
    });
    const { renderer, scene, camera, isSoftwareGl, maxAnisotropy } = bundle;

    // Golden sunset racing sky
    scene.add(
      createSkyDome('#1d4ed8', '#fb923c', '#fde68a', new THREE.Vector3(-0.35, 0.22, -0.9))
    );
    const sun = addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xfed7aa,
      groundColor: 0x365314,
      sunColor: 0xffedd5,
      sunIntensity: 2.3,
      hemiIntensity: 0.95,
      sunPos: [-28, 32, -24],
      shadowRange: 30,
    });

    // Coastal meadow + 4-lane racing highway
    const grassTex = createGrassTexture(maxAnisotropy, 16, 22, 'valley');
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 340),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.04, -90);
    ground.receiveShadow = true;
    scene.add(ground);

    const asphaltTex = createAsphaltTexture(maxAnisotropy, 4, 16);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(15.6, 300),
      new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.72, metalness: 0.08 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -90);
    road.receiveShadow = true;
    scene.add(road);

    // Metallic crash barriers
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.28 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.45 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 300), railMat);
      rail.position.set(side * 8.15, 0.55, -90);
      scene.add(rail);
    }

    // Player Sports Car
    const playerCar = buildSportsCarModel(0xe11d48, 0xf8fafc);
    playerCar.group.position.set(-1.8, 0, 0);
    scene.add(playerCar.group);

    // Roadside pine trees & highway arches
    const scenery: ScenerySlot[] = [];
    const archMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    const archGlowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let i = 0; i < 16; i++) {
      const z = -i * 17 + 25;
      for (const side of [-1, 1]) {
        const g = new THREE.Group();
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), postMat);
        post.position.set(side * 8.15, 0.4, 0);
        g.add(post);

        const tree = buildTreeModel('pine');
        tree.position.set(side * (12.5 + (i % 3) * 2.4), 0, 0);
        tree.scale.setScalar(1.0 + (i % 3) * 0.28);
        g.add(tree);

        g.position.z = z;
        scene.add(g);
        scenery.push({ mesh: g, z });
      }
      if (i % 5 === 0) {
        const arch = new THREE.Group();
        const colL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.2, 0.55), archMat);
        colL.position.set(-8.9, 3.6, 0);
        arch.add(colL);
        const colR = colL.clone();
        colR.position.x = 8.9;
        arch.add(colR);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.75, 0.7), archMat);
        beam.position.set(0, 7.2, 0);
        arch.add(beam);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.18, 0.76), archGlowMat);
        strip.position.set(0, 7.05, 0);
        arch.add(strip);
        arch.position.z = z;
        scene.add(arch);
        scenery.push({ mesh: arch, z });
      }
    }

    // Distant mountain silhouettes on sides for depth
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x3f4e3c, roughness: 0.96, flatShading: true });
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(22 + (i % 3) * 10, 28 + (i % 4) * 12, 6),
        mtnMat
      );
      peak.position.set(side * (62 + (i % 3) * 16), 12, -30 - i * 24);
      scene.add(peak);
    }

    // Rival traffic cars
    const rivalColors = [0x0ea5e9, 0xfacc15, 0x22c55e, 0xa855f7, 0xf97316, 0xf8fafc, 0x14b8a6];
    const rivals: RivalSlot[] = [];
    for (let i = 0; i < 7; i++) {
      const lane = i % 4;
      const mesh = buildTrafficCarModel(
        rivalColors[i % rivalColors.length],
        i % 3 === 0 ? 'suv' : 'sedan'
      );
      const z = -42 - i * 31;
      mesh.position.set(LANE_XS[lane], 0, z);
      scene.add(mesh);
      rivals.push({ mesh, lane, z, speed: 16 + (i % 4) * 3.5 });
    }

    // Spinning golden coins
    const coinGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 18);
    coinGeo.rotateZ(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.9,
      roughness: 0.18,
    });
    const coins: CoinSlot[] = [];
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      const lane = (i * 3 + 1) % 4;
      const z = -34 - i * 34;
      mesh.position.set(LANE_XS[lane], 1.15, z);
      scene.add(mesh);
      coins.push({ mesh, lane, z, collected: false });
    }

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: 0.08,
      maxPitch: 1.15,
      minDistance: 6.5,
      maxDistance: 20,
    });

    const ro = new ResizeObserver(() => bundle.resize());
    ro.observe(container);

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let hudTimer = 0;

    const resetWorld = () => {
      rivals.forEach((r, i) => {
        r.lane = (i * 3) % 4;
        r.z = -52 - i * 32;
        r.mesh.position.set(LANE_XS[r.lane], 0, r.z);
      });
      coins.forEach((c, i) => {
        c.lane = (i * 2 + 1) % 4;
        c.z = -35 - i * 32;
        c.collected = false;
        c.mesh.visible = true;
        c.mesh.position.set(LANE_XS[c.lane], 1.15, c.z);
      });
    };

    const loop = createFrameLoop(renderer, isSoftwareGl, (dt, elapsed) => {
      const s = simRef.current;
      const orb = orbitRef.current;
      const st = statusRef.current;

      if (s.resetSignal) {
        s.resetSignal = false;
        resetWorld();
      }

      const active = st === 'playing';
      const cruising = st === 'idle';
      let worldSpeed = cruising ? 28 : 0;

      if (active) {
        const useNitro = s.keys.nitro && s.nitro > 4;
        s.nitroActive = useNitro;
        if (useNitro) {
          s.nitro = Math.max(0, s.nitro - dt * 36);
        } else {
          s.nitro = Math.min(100, s.nitro + dt * 10);
        }

        const baseSpd = 38 + Math.min(26, s.score * 0.012);
        const targetSpd = useNitro
          ? baseSpd + 28
          : s.keys.up
          ? baseSpd + 12
          : s.keys.down
          ? Math.max(20, baseSpd - 16)
          : baseSpd;

        s.speed = THREE.MathUtils.lerp(s.speed, targetSpd, dt * 4);
        worldSpeed = s.speed;

        const steer = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
        s.targetX = THREE.MathUtils.clamp(s.targetX + steer * 15 * dt, -6.4, 6.4);
        const prevX = s.carX;
        s.carX = THREE.MathUtils.lerp(s.carX, s.targetX, dt * 11);
        s.tilt = THREE.MathUtils.lerp(s.tilt, -(s.carX - prevX) * 2.2, dt * 12);

        s.score += worldSpeed * dt * (useNitro ? 1.45 : 0.72);
      } else if (cruising) {
        s.carX = Math.sin(elapsed * 0.6) * 2.2;
        s.tilt = Math.cos(elapsed * 0.6) * 0.04;
        s.nitroActive = false;
      }

      // Dynamic FOV kick with nitro
      const targetFov = active && s.nitroActive ? 72 : 62;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 6);
        camera.updateProjectionMatrix();
      }

      // Scroll textures
      asphaltTex.offset.y -= worldSpeed * dt * 0.056;
      grassTex.offset.y -= worldSpeed * dt * 0.068;

      // Update player car
      playerCar.group.position.x = s.carX;
      playerCar.group.rotation.z = s.tilt;
      playerCar.group.rotation.y = s.tilt * 0.65;
      for (const w of playerCar.wheels) {
        w.rotation.x -= worldSpeed * dt * 1.4;
      }
      for (const f of playerCar.flames) {
        f.visible = active && s.nitroActive;
        if (f.visible) {
          f.scale.set(1, 0.8 + Math.random() * 0.7, 1);
        }
      }

      // Scenery scroll
      for (const sc of scenery) {
        sc.z += worldSpeed * dt;
        if (sc.z > 35) sc.z -= 272;
        sc.mesh.position.z = sc.z;
      }

      // Coins
      for (const c of coins) {
        c.z += worldSpeed * dt;
        if (c.z > 24) {
          c.z = -175 - Math.random() * 40;
          c.lane = Math.floor(Math.random() * 4);
          c.collected = false;
          c.mesh.visible = true;
        }
        c.mesh.position.set(LANE_XS[c.lane], 1.15 + Math.sin(elapsed * 4 + c.lane) * 0.18, c.z);
        c.mesh.rotation.y += dt * 3.5;

        if (active && !c.collected && Math.abs(c.z) < 2.7 && Math.abs(LANE_XS[c.lane] - s.carX) < 1.85) {
          c.collected = true;
          c.mesh.visible = false;
          s.coins += 1;
          s.score += 75;
          s.nitro = Math.min(100, s.nitro + 18);
          playScoreFx(mutedRef.current);
        }
      }

      // Rival cars & collisions
      for (const r of rivals) {
        r.z += (worldSpeed - r.speed * 0.45) * dt;
        if (r.z > 24) {
          r.z = -195 - Math.random() * 40;
          r.lane = Math.floor(Math.random() * 4);
          r.mesh.position.x = LANE_XS[r.lane];
        }
        r.mesh.position.z = r.z;

        if (active && Math.abs(r.z) < 3.65 && Math.abs(r.mesh.position.x - s.carX) < 1.65) {
          const finalScore = Math.round(s.score);
          playGameOverFx(mutedRef.current);
          setStatus('crashed');
          setHud({
            score: finalScore,
            speedKmh: 0,
            nitroPct: Math.round(s.nitro),
            coins: s.coins,
          });
          onGameEndRef.current(
            finalScore,
            Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
            false
          );
          return;
        }
      }

      sun.target.position.set(s.carX, 0, -14);
      sun.target.updateMatrixWorld();

      // 360° Camera
      const mode = cameraModeRef.current;
      if (cruising && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.34;
        orb.targetPitch = 0.22;
        orb.targetDistance = 9.4;
      } else if (mode === 'chase' && !orb.dragging && performance.now() - orb.lastDragTime > 1600) {
        orb.targetYaw = THREE.MathUtils.lerp(orb.targetYaw, 0, dt * 1.8);
        orb.targetPitch = THREE.MathUtils.lerp(orb.targetPitch, 0.25, dt * 1.8);
        orb.targetDistance = THREE.MathUtils.lerp(orb.targetDistance, 10.5, dt * 1.8);
      }

      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 7);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 7);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 7);

      if (mode === 'cockpit' && active) {
        camPos.set(s.carX, 1.38, -0.3);
        lookTarget.set(s.carX + Math.sin(orb.yaw) * 18, 1.25, -28);
      } else if (mode === 'overhead' && active) {
        camPos.set(s.carX + Math.sin(orb.yaw) * 6, 22, 10 + Math.cos(orb.yaw) * 6);
        lookTarget.set(s.carX, 0.3, -10);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(
          s.carX + Math.sin(orb.yaw) * horiz,
          Math.max(1.2, 1.35 + vert),
          Math.cos(orb.yaw) * horiz
        );
        lookTarget.set(s.carX, 0.9, -2.5);
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.1 && active) {
        hudTimer = 0;
        setHud({
          score: Math.round(s.score),
          speedKmh: Math.round(s.speed * 3.8),
          nitroPct: Math.round(s.nitro),
          coins: s.coins,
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
          <span>Score <strong className="font-mono-num text-amber-300">{hud.score}</strong></span>
          <span className="text-white/30">|</span>
          <span><strong className="font-mono-num text-sky-300">{hud.speedKmh}</strong> km/h</span>
          <span className="text-white/30">|</span>
          <span className="text-yellow-300 font-mono-num">Coins {hud.coins}</span>
        </div>

        <div
          className="flex items-center gap-2 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          <Flame className="w-3.5 h-3.5 text-sky-300" />
          <div className="w-16 h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-100"
              style={{ width: `${hud.nitroPct}%` }}
            />
          </div>
          <span className="text-amber-300 font-mono-num ml-1">Best {bestScore}</span>
        </div>
      </div>

      <Camera3DDock
        mode={cameraMode}
        onModeChange={(m) => {
          playMoveFx(muted);
          setCameraMode(m);
        }}
        onReset360={resetCamera360}
        accent="#f43f5e"
        accentText="#ffffff"
      />

      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-rose-300 mb-1">
              Real 3D · 360° Camera
            </span>
            <h3 className="font-display text-lg font-bold">Car Racing Turbo 3D</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag screen to spin 360° around your GT car. Use Arrow/WASD + Space (Nitro) to race!
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-500 text-white font-extrabold text-sm hover:bg-rose-400 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Race</span>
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
            <h3 className="font-display text-2xl font-bold text-rose-400">Wrecked!</h3>
            <p className="text-xs text-white/75 mt-1">
              Score: <strong className="text-amber-300 font-mono-num">{hud.score}</strong> · Coins:{' '}
              <strong className="text-yellow-300 font-mono-num">{hud.coins}</strong>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-500 text-white font-extrabold text-sm hover:bg-rose-400 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Race Again</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
