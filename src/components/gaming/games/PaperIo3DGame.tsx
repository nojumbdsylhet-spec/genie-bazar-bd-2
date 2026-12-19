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

const GRID = 20;
const CELL = 1.6;
const HALF = (GRID * CELL) / 2;

export function PaperIo3DGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({ pct: 4, score: 0 });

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

  const orbitRef = useRef(createOrbitState(0.55, 0.72, 26));
  const simRef = useRef({
    gx: 10,
    gz: 10,
    dx: 0,
    dz: -1,
    stepAccum: 0,
    owner: new Int8Array(GRID * GRID),
    trail: new Set<number>(),
    score: 0,
    startTime: 0,
    resetSignal: false,
  });

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.gx = 10;
    s.gz = 10;
    s.dx = 0;
    s.dz = -1;
    s.stepAccum = 0;
    s.owner.fill(0);
    s.trail.clear();
    for (let z = 8; z <= 11; z++) {
      for (let x = 8; x <= 11; x++) {
        s.owner[z * GRID + x] = 1;
      }
    }
    s.score = 16;
    s.startTime = Date.now();
    s.resetSignal = true;
    orbitRef.current.targetYaw = 0.55;
    orbitRef.current.targetPitch = 0.72;
    orbitRef.current.targetDistance = 26;
    setHud({ pct: Math.round((16 / (GRID * GRID)) * 100), score: 16 });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0.55;
    orbitRef.current.targetPitch = 0.72;
    orbitRef.current.targetDistance = 26;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        if (statusRef.current === 'playing') e.preventDefault();
      }
      if (statusRef.current !== 'playing') return;
      const s = simRef.current;
      if ((e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') && s.dx !== 1) {
        s.dx = -1;
        s.dz = 0;
      } else if ((e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') && s.dx !== -1) {
        s.dx = 1;
        s.dz = 0;
      } else if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && s.dz !== 1) {
        s.dx = 0;
        s.dz = -1;
      } else if ((e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') && s.dz !== -1) {
        s.dx = 0;
        s.dz = 1;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createGameRenderer(container, {
      fov: 54,
      fogColor: 0xe0f2fe,
      fogNear: 55,
      fogFar: 165,
      exposure: 1.08,
    });
    const { renderer, scene, camera, isSoftwareGl } = bundle;

    scene.add(createSkyDome('#0284c7', '#e0f2fe', '#f8fafc'));
    addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xe0f2fe,
      groundColor: 0x94a3b8,
      sunIntensity: 2.0,
      hemiIntensity: 1.05,
      sunPos: [26, 48, 22],
      shadowRange: 30,
    });

    // Raised tile board
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(GRID * CELL + 1.2, 1.2, GRID * CELL + 1.2),
      baseMat
    );
    board.position.y = -0.7;
    scene.add(board);

    const tileGeo = new THREE.BoxGeometry(CELL - 0.1, 0.25, CELL - 0.1);
    const neutralMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
    const ownedMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.32, metalness: 0.15 });
    const trailMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const tiles: THREE.Mesh[] = [];
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const m = new THREE.Mesh(tileGeo, neutralMat);
        m.position.set(x * CELL - HALF + CELL / 2, 0, z * CELL - HALF + CELL / 2);
        m.receiveShadow = true;
        scene.add(m);
        tiles.push(m);
      }
    }

    // Player 3D cube avatar
    const avatar = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.15, 1.15),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, clearcoat: 1, roughness: 0.18 })
    );
    avatar.position.y = 0.72;
    avatar.castShadow = !isSoftwareGl;
    scene.add(avatar);

    // Seed initial territory preview
    for (let z = 8; z <= 11; z++) {
      for (let x = 8; x <= 11; x++) {
        simRef.current.owner[z * GRID + x] = 1;
      }
    }

    const syncTileVisuals = () => {
      const s = simRef.current;
      for (let i = 0; i < GRID * GRID; i++) {
        const m = tiles[i];
        if (s.trail.has(i)) {
          m.material = trailMat;
          m.position.y = 0.22;
        } else if (s.owner[i] === 1) {
          m.material = ownedMat;
          m.position.y = 0.16;
        } else {
          m.material = neutralMat;
          m.position.y = 0;
        }
      }
    };
    syncTileVisuals();

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: 0.2,
      maxPitch: 1.38,
      minDistance: 10,
      maxDistance: 44,
    });

    const ro = new ResizeObserver(() => bundle.resize());
    ro.observe(container);

    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    const loop = createFrameLoop(renderer, isSoftwareGl, (dt) => {
      const s = simRef.current;
      const orb = orbitRef.current;
      const st = statusRef.current;

      if (s.resetSignal) {
        s.resetSignal = false;
        syncTileVisuals();
      }

      if (st === 'playing') {
        s.stepAccum += dt;
        if (s.stepAccum >= 0.18) {
          s.stepAccum = 0;
          const nx = s.gx + s.dx;
          const nz = s.gz + s.dz;
          if (nx < 0 || nx >= GRID || nz < 0 || nz >= GRID) {
            playGameOverFx(mutedRef.current);
            setStatus('crashed');
            onGameEndRef.current(
              s.score,
              Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
              false
            );
            return;
          }
          const idx = nz * GRID + nx;
          if (s.trail.has(idx)) {
            playGameOverFx(mutedRef.current);
            setStatus('crashed');
            onGameEndRef.current(
              s.score,
              Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
              false
            );
            return;
          }
          s.gx = nx;
          s.gz = nz;
          if (s.owner[idx] === 1 && s.trail.size > 0) {
            // Capture trail & expand!
            s.trail.forEach((tIdx) => {
              s.owner[tIdx] = 1;
            });
            const gained = s.trail.size;
            s.trail.clear();
            let total = 0;
            for (let i = 0; i < GRID * GRID; i++) {
              if (s.owner[i] === 1) total++;
            }
            s.score = total * 10;
            playScoreFx(mutedRef.current);
            setHud({
              pct: Math.round((total / (GRID * GRID)) * 100),
              score: s.score + gained * 5,
            });
          } else if (s.owner[idx] !== 1) {
            s.trail.add(idx);
          }
          syncTileVisuals();
        }
      }

      const targetX = s.gx * CELL - HALF + CELL / 2;
      const targetZ = s.gz * CELL - HALF + CELL / 2;
      avatar.position.x = THREE.MathUtils.lerp(avatar.position.x, targetX, dt * 12);
      avatar.position.z = THREE.MathUtils.lerp(avatar.position.z, targetZ, dt * 12);

      const mode = cameraModeRef.current;
      if (st === 'idle' && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.24;
      }
      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 6);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 6);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 6);

      if (mode === 'overhead' && st === 'playing') {
        camPos.set(0, 38, 1);
        lookTarget.set(0, 0, 0);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(Math.sin(orb.yaw) * horiz, Math.max(4, vert), Math.cos(orb.yaw) * horiz);
        lookTarget.set(0, 0, 0);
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

      <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2 text-white">
        <div
          className="flex items-center gap-3 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          <span>Map <strong className="font-mono-num text-sky-300">{hud.pct}%</strong></span>
          <span className="text-white/30">|</span>
          <span>Score <strong className="font-mono-num text-amber-300">{hud.score}</strong></span>
        </div>
        <div
          className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold text-amber-300 font-mono-num"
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
              Real 3D · 360° Territory Board
            </span>
            <h3 className="font-display text-lg font-bold">Paper.io 3D Arena</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag arena to spin 360°! Arrow/WASD or Touch buttons to claim territory without hitting your trail.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-400 text-slate-950 font-extrabold text-sm hover:bg-sky-300 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Capture</span>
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
            <h3 className="font-display text-2xl font-bold text-rose-400">Cut Off!</h3>
            <p className="text-xs text-white/75 mt-1">
              Claimed: <strong className="text-sky-300 font-mono-num">{hud.pct}%</strong> · Score:{' '}
              <strong className="text-amber-300 font-mono-num">{hud.score}</strong>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-400 text-slate-950 font-extrabold text-sm hover:bg-sky-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Capture Again</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
