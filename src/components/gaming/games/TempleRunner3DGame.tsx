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
  buildTempleRunnerModel,
  buildTreeModel,
  createFrameLoop,
  createGameRenderer,
  createGrassTexture,
  createOrbitState,
  createSkyDome,
  createStoneTexture,
  type Camera3DMode,
} from '../three/threeSceneUtils.ts';

interface GameProps {
  muted: boolean;
  bestScore: number;
  locked?: boolean;
  onGameStart: () => void;
  onGameEnd: (score: number, durationSeconds: number, completed: boolean) => void;
}

const LANE_XS = [-2.9, 0, 2.9];

interface ObstacleSlot {
  mesh: THREE.Group;
  lane: number;
  z: number;
  kind: 'low' | 'high' | 'pillar';
}

interface CoinSlot {
  mesh: THREE.Mesh;
  lane: number;
  z: number;
  collected: boolean;
}

interface PillarSlot {
  mesh: THREE.Group;
  z: number;
}

export function TempleRunner3DGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({ score: 0, coins: 0, dist: 0 });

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

  const orbitRef = useRef(createOrbitState(0, 0.34, 9.5));
  const simRef = useRef({
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    slideTimer: 0,
    speed: 19,
    dist: 0,
    score: 0,
    coins: 0,
    startTime: 0,
    resetSignal: false,
  });

  const triggerLane = useCallback((delta: number) => {
    if (statusRef.current !== 'playing') return;
    const s = simRef.current;
    const next = THREE.MathUtils.clamp(s.lane + delta, 0, 2);
    if (next !== s.lane) {
      s.lane = next;
      playMoveFx(mutedRef.current);
    }
  }, []);

  const triggerJump = useCallback(() => {
    if (statusRef.current !== 'playing') return;
    const s = simRef.current;
    if (s.y <= 0.05) {
      s.vy = 13.5;
      s.slideTimer = 0;
      playMoveFx(mutedRef.current);
    }
  }, []);

  const triggerSlide = useCallback(() => {
    if (statusRef.current !== 'playing') return;
    const s = simRef.current;
    s.slideTimer = 0.65;
    if (s.y > 0.2) s.vy = -16;
    playMoveFx(mutedRef.current);
  }, []);

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.lane = 1;
    s.x = 0;
    s.y = 0;
    s.vy = 0;
    s.slideTimer = 0;
    s.speed = 20;
    s.dist = 0;
    s.score = 0;
    s.coins = 0;
    s.startTime = Date.now();
    s.resetSignal = true;
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.34;
    orbitRef.current.targetDistance = 9.5;
    setHud({ score: 0, coins: 0, dist: 0 });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.34;
    orbitRef.current.targetDistance = 9.5;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        if (statusRef.current === 'playing') e.preventDefault();
      }
      if (e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') triggerLane(-1);
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') triggerLane(1);
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') triggerJump();
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') triggerSlide();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerLane, triggerJump, triggerSlide]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createGameRenderer(container, {
      fov: 60,
      fogColor: 0x365314,
      fogNear: 38,
      fogFar: 175,
      exposure: 1.12,
    });
    const { renderer, scene, camera, isSoftwareGl, maxAnisotropy } = bundle;

    // Warm sunlit jungle sky
    scene.add(
      createSkyDome('#0f766e', '#a3e635', '#fef3c7', new THREE.Vector3(0.4, 0.32, -0.85))
    );
    const sun = addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xd9f99d,
      groundColor: 0x1c1917,
      sunColor: 0xfef3c7,
      sunIntensity: 2.2,
      hemiIntensity: 1.0,
      sunPos: [26, 42, 18],
      shadowRange: 28,
    });

    // Jungle canopy floor far below the stone bridge
    const jungleTex = createGrassTexture(maxAnisotropy, 20, 24, 'jungle');
    const valley = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 280),
      new THREE.MeshStandardMaterial({ map: jungleTex, roughness: 0.96 })
    );
    valley.rotation.x = -Math.PI / 2;
    valley.position.set(0, -4.5, -75);
    scene.add(valley);

    // Elevated carved stone temple causeway
    const stoneTex = createStoneTexture(maxAnisotropy, 1, 18);
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 4.5, 260),
      new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.86, metalness: 0.05 })
    );
    bridge.position.set(0, -2.25, -75);
    bridge.receiveShadow = true;
    scene.add(bridge);

    // Side parapet curbs
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88 });
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 260), wallMat);
      curb.position.set(side * 5.0, 0.35, -75);
      curb.receiveShadow = true;
      scene.add(curb);
    }

    // Explorer Runner Character
    const runner = buildTempleRunnerModel();
    runner.group.position.set(0, 0, 0);
    scene.add(runner.group);

    // Torch pillars, jungle arches & trees along bridge
    const pillars: PillarSlot[] = [];
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });
    for (let i = 0; i < 14; i++) {
      const z = -i * 15 + 20;
      const g = new THREE.Group();
      for (const side of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.2, 0.95), stoneDarkMat);
        p.position.set(side * 5.2, 2.1, 0);
        p.castShadow = !isSoftwareGl;
        g.add(p);
        // Brazier fire
        const fire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.85, 8), flameMat);
        fire.position.set(side * 5.2, 4.55, 0);
        g.add(fire);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), glowMat);
        core.position.set(side * 5.2, 4.35, 0);
        g.add(core);

        const tree = buildTreeModel('city');
        tree.position.set(side * (9.8 + (i % 3) * 2.2), -4.5, 0);
        tree.scale.setScalar(2.4 + (i % 2) * 0.5);
        g.add(tree);
      }
      if (i % 4 === 0) {
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.1, 1.15), stoneDarkMat);
        lintel.position.set(0, 6.4, 0);
        g.add(lintel);
        for (const side of [-1, 1]) {
          const ext = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.4, 0.95), stoneDarkMat);
          ext.position.set(side * 5.2, 5.2, 0);
          g.add(ext);
        }
      }
      g.position.z = z;
      scene.add(g);
      pillars.push({ mesh: g, z });
    }

    // Obstacles Pool (low log jump, high stone gate slide, full stone pillar dodge)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.92 });
    const obstacleMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.88 });
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const obstacles: ObstacleSlot[] = [];
    const buildObstacleMesh = (kind: 'low' | 'high' | 'pillar'): THREE.Group => {
      const g = new THREE.Group();
      if (kind === 'low') {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 2.4, 12), woodMat);
        log.rotation.z = Math.PI / 2;
        log.position.y = 0.55;
        log.castShadow = true;
        g.add(log);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.98), warnMat);
        stripe.position.y = 0.95;
        g.add(stripe);
      } else if (kind === 'high') {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.45, 0.85), obstacleMat);
        beam.position.y = 2.05;
        beam.castShadow = true;
        g.add(beam);
        for (const s of [-1.15, 1.15]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.8, 0.65), obstacleMat);
          post.position.set(s, 1.4, 0);
          g.add(post);
        }
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.88), warnMat);
        stripe.position.y = 1.38;
        g.add(stripe);
      } else {
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.6, 1.9), obstacleMat);
        col.position.y = 1.8;
        col.castShadow = true;
        g.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 2.2), warnMat);
        cap.position.y = 3.65;
        g.add(cap);
      }
      return g;
    };

    const kinds: Array<'low' | 'high' | 'pillar'> = ['low', 'high', 'pillar'];
    for (let i = 0; i < 6; i++) {
      const kind = kinds[i % 3];
      const lane = i % 3;
      const mesh = buildObstacleMesh(kind);
      const z = -34 - i * 28;
      mesh.position.set(LANE_XS[lane], 0, z);
      scene.add(mesh);
      obstacles.push({ mesh, lane, z, kind });
    }

    // Golden Temple Idols / Coins
    const coinGeo = new THREE.OctahedronGeometry(0.45, 0);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.2,
    });
    const coins: CoinSlot[] = [];
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      const lane = Math.floor(i / 3) % 3;
      const z = -18 - i * 16;
      mesh.position.set(LANE_XS[lane], 1.25, z);
      scene.add(mesh);
      coins.push({ mesh, lane, z, collected: false });
    }

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: 0.1,
      maxPitch: 1.2,
      minDistance: 6,
      maxDistance: 20,
    });

    const ro = new ResizeObserver(() => bundle.resize());
    ro.observe(container);

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let hudTimer = 0;

    const resetWorld = () => {
      obstacles.forEach((ob, i) => {
        ob.lane = (i * 2) % 3;
        ob.z = -38 - i * 28;
        ob.mesh.position.set(LANE_XS[ob.lane], 0, ob.z);
      });
      coins.forEach((c, i) => {
        c.lane = i % 3;
        c.z = -18 - i * 16;
        c.collected = false;
        c.mesh.visible = true;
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
      const worldSpeed = active ? s.speed : cruising ? 11 : 0;

      if (active) {
        s.speed = Math.min(36, 20 + s.dist * 0.015);
        s.dist += worldSpeed * dt;
        s.score += worldSpeed * dt * 1.1;

        s.x = THREE.MathUtils.lerp(s.x, LANE_XS[s.lane], dt * 13);
        s.vy -= 36 * dt;
        s.y += s.vy * dt;
        if (s.y <= 0) {
          s.y = 0;
          s.vy = 0;
        }
        if (s.slideTimer > 0) s.slideTimer = Math.max(0, s.slideTimer - dt);
      } else if (cruising) {
        s.x = 0;
        s.y = 0;
      }

      // Scroll textures
      stoneTex.offset.y -= worldSpeed * dt * 0.072;
      jungleTex.offset.y -= worldSpeed * dt * 0.055;

      // Animate articulated explorer character
      const runCycle = elapsed * (active ? worldSpeed * 0.65 : 9);
      const isSliding = active && s.slideTimer > 0;
      runner.group.position.set(s.x, s.y, 0);
      runner.group.rotation.z = (LANE_XS[s.lane] - s.x) * -0.14;
      runner.group.scale.y = isSliding ? 0.48 : 1;
      runner.group.rotation.x = isSliding ? -0.45 : active ? 0.14 : 0.08;
      runner.leftArm.rotation.x = s.y > 0.2 ? -1.1 : Math.sin(runCycle) * 0.9;
      runner.rightArm.rotation.x = s.y > 0.2 ? -0.6 : -Math.sin(runCycle) * 0.9;
      runner.leftLeg.rotation.x = s.y > 0.2 ? 0.45 : -Math.sin(runCycle) * 0.95;
      runner.rightLeg.rotation.x = s.y > 0.2 ? -0.35 : Math.sin(runCycle) * 0.95;
      runner.scarf.rotation.y = Math.sin(elapsed * 14) * 0.35;

      // Pillars & flames
      for (const p of pillars) {
        p.z += worldSpeed * dt;
        if (p.z > 25) p.z -= 210;
        p.mesh.position.z = p.z;
      }

      // Coins
      for (const c of coins) {
        c.z += worldSpeed * dt;
        if (c.z > 16) {
          c.z = -150 - Math.random() * 20;
          c.lane = Math.floor(Math.random() * 3);
          c.collected = false;
          c.mesh.visible = true;
        }
        c.mesh.position.set(LANE_XS[c.lane], 1.25 + Math.sin(elapsed * 4 + c.lane) * 0.2, c.z);
        c.mesh.rotation.y += dt * 3.8;

        if (active && !c.collected && Math.abs(c.z) < 1.35 && Math.abs(LANE_XS[c.lane] - s.x) < 1.1) {
          c.collected = true;
          c.mesh.visible = false;
          s.coins += 1;
          s.score += 50;
          playScoreFx(mutedRef.current);
        }
      }

      // Obstacles & collision
      for (const ob of obstacles) {
        ob.z += worldSpeed * dt;
        if (ob.z > 18) {
          ob.z = -150 - Math.random() * 30;
          ob.lane = Math.floor(Math.random() * 3);
          ob.mesh.position.x = LANE_XS[ob.lane];
        }
        ob.mesh.position.z = ob.z;

        if (active && Math.abs(ob.z) < 0.95 && Math.abs(LANE_XS[ob.lane] - s.x) < 1.15) {
          const hit =
            ob.kind === 'pillar'
              ? true
              : ob.kind === 'low'
              ? s.y < 0.88
              : s.slideTimer <= 0.05;
          if (hit) {
            const finalScore = Math.round(s.score);
            playGameOverFx(mutedRef.current);
            setStatus('crashed');
            setHud({ score: finalScore, coins: s.coins, dist: Math.round(s.dist) });
            onGameEndRef.current(
              finalScore,
              Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
              false
            );
            return;
          }
        }
      }

      sun.target.position.set(s.x, 0, -10);
      sun.target.updateMatrixWorld();

      // 360° Camera
      const mode = cameraModeRef.current;
      if (cruising && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.32;
        orb.targetPitch = 0.28;
        orb.targetDistance = 8.4;
      } else if (mode === 'chase' && !orb.dragging && performance.now() - orb.lastDragTime > 1600) {
        orb.targetYaw = THREE.MathUtils.lerp(orb.targetYaw, 0, dt * 1.8);
        orb.targetPitch = THREE.MathUtils.lerp(orb.targetPitch, 0.34, dt * 1.8);
        orb.targetDistance = THREE.MathUtils.lerp(orb.targetDistance, 9.5, dt * 1.8);
      }

      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 7);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 7);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 7);

      if (mode === 'cockpit' && active) {
        camPos.set(s.x, s.y + 2.0, -0.35);
        lookTarget.set(s.x + Math.sin(orb.yaw) * 14, s.y + 1.4, -22);
      } else if (mode === 'overhead' && active) {
        camPos.set(s.x + Math.sin(orb.yaw) * 6, 18, 9 + Math.cos(orb.yaw) * 6);
        lookTarget.set(s.x, 0.5, -8);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(
          s.x + Math.sin(orb.yaw) * horiz,
          Math.max(1.6, 2.2 + vert),
          Math.cos(orb.yaw) * horiz
        );
        lookTarget.set(s.x, s.y + 1.4, -2.2);
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.1 && active) {
        hudTimer = 0;
        setHud({
          score: Math.round(s.score),
          coins: s.coins,
          dist: Math.round(s.dist),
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
          <span><strong className="font-mono-num text-lime-300">{hud.dist}m</strong></span>
          <span className="text-white/30">|</span>
          <span className="text-yellow-300 font-mono-num">Idols {hud.coins}</span>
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
        accent="#f59e0b"
        accentText="#0f172a"
      />

      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-amber-300 mb-1">
              Real 3D · 360° Camera
            </span>
            <h3 className="font-display text-lg font-bold">Temple Endless Runner 3D</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag screen to spin 360°! Arrow/WASD or Touch buttons: Left/Right dodge, Up jump, Down slide.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-sm hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Run</span>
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
            <h3 className="font-display text-2xl font-bold text-amber-400">Run Over!</h3>
            <p className="text-xs text-white/75 mt-1">
              Score: <strong className="text-amber-300 font-mono-num">{hud.score}</strong> ·{' '}
              {hud.dist}m · Idols: <strong className="text-yellow-300 font-mono-num">{hud.coins}</strong>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-sm hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Run Again</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
