import { Play, RotateCcw, Users } from 'lucide-react';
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
  buildBusModel,
  buildTrafficCarModel,
  buildTreeModel,
  createAsphaltTexture,
  createBuildingFacadeTexture,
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

const LANE_XS = [-6.3, -2.1, 2.1, 6.3];
const ROUTE_DISTANCE = 1400;

interface TrafficSlot {
  mesh: THREE.Group;
  lane: number;
  z: number;
  speed: number;
  length: number;
}

interface StopSlot {
  mesh: THREE.Group;
  z: number;
  boarded: boolean;
  passengers: number;
}

interface RoadsideProp {
  mesh: THREE.Group;
  z: number;
}

export function RealBusDrivingGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'won' | 'crashed'>('idle');
  const [cameraMode, setCameraMode] = useState<Camera3DMode>('chase');
  const [hud, setHud] = useState({
    score: 0,
    speedKmh: 52,
    passengers: 0,
    progressPct: 0,
    hp: 3,
    toast: '',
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

  const orbitRef = useRef(createOrbitState(0, 0.28, 13.5));
  const simRef = useRef({
    busX: -2.1,
    targetX: -2.1,
    busTilt: 0,
    speed: 22,
    distance: 0,
    score: 0,
    passengers: 0,
    hp: 3,
    invuln: 0,
    startTime: 0,
    toastTimer: 0,
    toast: '',
    keys: { left: false, right: false, up: false, down: false },
    resetSignal: false,
  });

  const startGame = useCallback(() => {
    if (lockedRef.current) return;
    playStartFx(mutedRef.current);
    const s = simRef.current;
    s.busX = -2.1;
    s.targetX = -2.1;
    s.busTilt = 0;
    s.speed = 24;
    s.distance = 0;
    s.score = 0;
    s.passengers = 0;
    s.hp = 3;
    s.invuln = 0;
    s.startTime = Date.now();
    s.toast = 'Drive smoothly & pick up passengers at glowing stops!';
    s.toastTimer = 2.6;
    s.resetSignal = true;
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.28;
    orbitRef.current.targetDistance = 13.5;
    setHud({ score: 0, speedKmh: 58, passengers: 0, progressPct: 0, hp: 3, toast: s.toast });
    setStatus('playing');
    onGameStartRef.current();
  }, []);

  const resetCamera360 = useCallback(() => {
    playMoveFx(mutedRef.current);
    orbitRef.current.targetYaw = 0;
    orbitRef.current.targetPitch = 0.28;
    orbitRef.current.targetDistance = 13.5;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        if (statusRef.current === 'playing') e.preventDefault();
      }
      const k = simRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') k.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') k.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') k.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') k.down = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = simRef.current.keys;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') k.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') k.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') k.up = false;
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
      fogColor: 0xcbeafe,
      fogNear: 55,
      fogFar: 220,
      exposure: 1.08,
    });
    const { renderer, scene, camera, isSoftwareGl, maxAnisotropy } = bundle;

    scene.add(createSkyDome('#0369a1', '#bae6fd', '#e0f2fe'));
    const sun = addOutdoorLighting(scene, isSoftwareGl, {
      skyColor: 0xbae6fd,
      groundColor: 0x3f6212,
      sunIntensity: 2.1,
      hemiIntensity: 1.05,
      sunPos: [36, 52, 22],
      shadowRange: 34,
    });

    // Ground meadow + 4-lane highway + sidewalks
    const grassTex = createGrassTexture(maxAnisotropy, 16, 20, 'meadow');
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 320),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.04, -75);
    ground.receiveShadow = true;
    scene.add(ground);

    const asphaltTex = createAsphaltTexture(maxAnisotropy, 4, 14);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(18.5, 290),
      new THREE.MeshStandardMaterial({
        map: asphaltTex,
        roughness: 0.78,
        metalness: 0.06,
      })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -75);
    road.receiveShadow = true;
    scene.add(road);

    const curbMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 });
    for (const side of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.24, 290), curbMat);
      walk.position.set(side * 12, 0.08, -75);
      walk.receiveShadow = true;
      scene.add(walk);
    }

    // Player City Bus
    const bus = buildBusModel();
    bus.group.position.set(-2.1, 0, 0);
    scene.add(bus.group);

    // Roadside skyscrapers, trees & street lamps
    const buildingPalette = ['#334155', '#475569', '#1e3a5f', '#3f3f46', '#1e293b'];
    const buildingTextures = buildingPalette.map((hex) =>
      createBuildingFacadeTexture(maxAnisotropy, hex, '#fde68a')
    );
    const buildings: RoadsideProp[] = [];
    const treesAndLamps: RoadsideProp[] = [];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

    for (let i = 0; i < 18; i++) {
      const z = -i * 15 + 30;
      for (const side of [-1, 1]) {
        // City building
        const h = 14 + (i % 4) * 7 + Math.random() * 8;
        const w = 7 + Math.random() * 5;
        const d = 8 + Math.random() * 4;
        const bGroup = new THREE.Group();
        const tex = buildingTextures[(i + (side > 0 ? 2 : 0)) % buildingTextures.length];
        const bMesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.25 })
        );
        bMesh.position.y = h / 2;
        bMesh.castShadow = !isSoftwareGl;
        bMesh.receiveShadow = true;
        bGroup.add(bMesh);
        // Roof parapet
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.4, 0.5, d + 0.4),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 })
        );
        cap.position.y = h + 0.2;
        bGroup.add(cap);
        bGroup.position.set(side * (21 + (i % 2) * 3.5), 0, z);
        scene.add(bGroup);
        buildings.push({ mesh: bGroup, z });

        // Alternating tree & street lamp
        const prop = new THREE.Group();
        if (i % 2 === 0) {
          const t = buildTreeModel('city');
          t.scale.setScalar(0.95 + Math.random() * 0.28);
          prop.add(t);
          prop.position.set(side * 12.6, 0.16, z);
        } else {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 8), poleMat);
          pole.position.y = 3.1;
          prop.add(pole);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.1), poleMat);
          arm.position.set(-side * 0.85, 6.1, 0);
          prop.add(arm);
          const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.26), lampBulbMat);
          bulb.position.set(-side * 1.5, 5.98, 0);
          prop.add(bulb);
          prop.position.set(side * 10.6, 0.16, z);
        }
        scene.add(prop);
        treesAndLamps.push({ mesh: prop, z });
      }
    }

    // Traffic Cars Pool
    const trafficColors = [0xef4444, 0x2563eb, 0x10b981, 0xeab308, 0x8b5cf6, 0xf8fafc, 0xf97316];
    const trafficKinds: Array<'sedan' | 'suv' | 'van'> = ['sedan', 'suv', 'van'];
    const traffic: TrafficSlot[] = [];
    for (let i = 0; i < 7; i++) {
      const lane = i % 4;
      const kind = trafficKinds[i % trafficKinds.length];
      const mesh = buildTrafficCarModel(trafficColors[i % trafficColors.length], kind);
      const z = -42 - i * 32;
      mesh.position.set(LANE_XS[lane], 0, z);
      scene.add(mesh);
      traffic.push({
        mesh,
        lane,
        z,
        speed: lane < 2 ? 12 + (i % 3) * 2.5 : 16 + (i % 3) * 3,
        length: kind === 'van' ? 4.8 : kind === 'suv' ? 4.35 : 4.05,
      });
    }

    // Bus Stop Shelters with waiting passengers (right edge)
    const stops: StopSlot[] = [];
    const shelterMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.5 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.38 });
    for (let i = 0; i < 2; i++) {
      const sg = new THREE.Group();
      const post1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), poleMat);
      post1.position.set(11.6, 1.4, -1.8);
      sg.add(post1);
      const post2 = post1.clone();
      post2.position.z = 1.8;
      sg.add(post2);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 4.4), shelterMat);
      roof.position.set(10.8, 2.9, 0);
      sg.add(roof);
      // Passenger silhouettes
      for (let p = 0; p < 3; p++) {
        const person = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.24, 0.9, 4, 8),
          new THREE.MeshStandardMaterial({
            color: p === 0 ? 0xf43f5e : p === 1 ? 0x3b82f6 : 0xfacc15,
            roughness: 0.7,
          })
        );
        person.position.set(10.4 + p * 0.15, 0.85, -1.1 + p * 1.1);
        sg.add(person);
      }
      // Glowing pickup lane zone on right lane
      const zone = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 10), beaconMat);
      zone.rotation.x = -Math.PI / 2;
      zone.position.set(6.3, 0.03, 0);
      sg.add(zone);

      const z = -95 - i * 115;
      sg.position.z = z;
      scene.add(sg);
      stops.push({ mesh: sg, z, boarded: false, passengers: 3 + i * 2 });
    }

    const detachDrag = attach360PointerDrag(renderer.domElement, orbitRef.current, {
      minPitch: 0.09,
      maxPitch: 1.18,
      minDistance: 7.5,
      maxDistance: 24,
    });

    const ro = new ResizeObserver(() => bundle.resize());
    ro.observe(container);

    // Pre-allocated vectors for zero-GC frame loop
    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let hudTimer = 0;

    const resetWorld = () => {
      traffic.forEach((t, i) => {
        t.lane = (i * 3) % 4;
        t.z = -48 - i * 32;
        t.mesh.position.set(LANE_XS[t.lane], 0, t.z);
      });
      stops.forEach((st, i) => {
        st.z = -95 - i * 120;
        st.boarded = false;
        st.mesh.position.z = st.z;
        st.mesh.visible = true;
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
      const worldSpeed = active ? s.speed : cruising ? 18 : 2;

      if (active) {
        // Throttle & steering
        const targetSpd = s.keys.up ? 40 : s.keys.down ? 12 : 26;
        s.speed = THREE.MathUtils.lerp(s.speed, targetSpd, dt * 3.5);

        const steerDir = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
        s.targetX = THREE.MathUtils.clamp(s.targetX + steerDir * 11.5 * dt, -7.2, 7.2);
        const prevX = s.busX;
        s.busX = THREE.MathUtils.lerp(s.busX, s.targetX, dt * 8.5);
        s.busTilt = THREE.MathUtils.lerp(s.busTilt, -(s.busX - prevX) * 1.4, dt * 10);

        s.distance += s.speed * dt;
        s.score += s.speed * dt * 0.45;
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.toastTimer > 0) {
          s.toastTimer -= dt;
          if (s.toastTimer <= 0) s.toast = '';
        }

        // Complete route check
        if (s.distance >= ROUTE_DISTANCE) {
          const finalScore = Math.round(s.score + s.passengers * 35);
          s.score = finalScore;
          playWinFx(mutedRef.current);
          setStatus('won');
          setHud({
            score: finalScore,
            speedKmh: 0,
            passengers: s.passengers,
            progressPct: 100,
            hp: s.hp,
            toast: 'Route Completed! Great driving!',
          });
          onGameEndRef.current(
            finalScore,
            Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
            true
          );
          return;
        }
      } else if (cruising) {
        s.busX = THREE.MathUtils.lerp(s.busX, Math.sin(elapsed * 0.4) * 2.2, dt * 2);
        s.busTilt = Math.cos(elapsed * 0.4) * 0.03;
      }

      // Scroll asphalt & meadow UVs seamlessly
      asphaltTex.offset.y -= worldSpeed * dt * 0.048;
      grassTex.offset.y -= worldSpeed * dt * 0.062;

      // Animate player bus & wheels
      bus.group.position.x = s.busX;
      bus.group.rotation.z = s.busTilt;
      bus.group.rotation.y = s.busTilt * 0.5;
      bus.group.position.y = active ? Math.sin(elapsed * 18) * 0.015 : 0;
      for (const w of bus.wheels) {
        w.rotation.x -= worldSpeed * dt * 1.1;
      }
      bus.group.visible = s.invuln <= 0 || Math.floor(elapsed * 16) % 2 === 0;

      // Move roadside buildings & trees
      for (const b of buildings) {
        b.z += worldSpeed * dt;
        if (b.z > 42) b.z -= 270;
        b.mesh.position.z = b.z;
      }
      for (const t of treesAndLamps) {
        t.z += worldSpeed * dt;
        if (t.z > 36) t.z -= 270;
        t.mesh.position.z = t.z;
      }

      // Update traffic cars & collisions
      for (const car of traffic) {
        car.z += (worldSpeed - car.speed * 0.55) * dt;
        if (car.z > 28) {
          car.z = -195 - Math.random() * 45;
          car.lane = Math.floor(Math.random() * 4);
          car.mesh.position.x = LANE_XS[car.lane];
        }
        car.mesh.position.z = car.z;

        if (active && s.invuln <= 0) {
          const dx = Math.abs(car.mesh.position.x - s.busX);
          const dz = Math.abs(car.z - 0);
          if (dx < 1.85 && dz < car.length * 0.5 + 2.85) {
            s.hp -= 1;
            s.invuln = 1.8;
            s.speed = Math.max(12, s.speed * 0.55);
            s.toast = s.hp > 0 ? 'Traffic bump! Watch the lanes!' : 'Bus damaged!';
            s.toastTimer = 2.0;
            playGameOverFx(mutedRef.current);
            if (s.hp <= 0) {
              const finalScore = Math.round(s.score);
              setStatus('crashed');
              setHud({
                score: finalScore,
                speedKmh: 0,
                passengers: s.passengers,
                progressPct: Math.min(100, Math.round((s.distance / ROUTE_DISTANCE) * 100)),
                hp: 0,
                toast: 'Crash! Tap Restart to drive again.',
              });
              onGameEndRef.current(
                finalScore,
                Math.max(1, Math.round((Date.now() - s.startTime) / 1000)),
                false
              );
              return;
            }
          }
        }
      }

      // Update bus stops & boarding
      for (const stop of stops) {
        stop.z += worldSpeed * dt;
        if (stop.z > 35) {
          stop.z = -210 - Math.random() * 30;
          stop.boarded = false;
          stop.passengers = 2 + Math.floor(Math.random() * 4);
        }
        stop.mesh.position.z = stop.z;

        if (active && !stop.boarded && Math.abs(stop.z) < 6.5 && s.busX > 4.2) {
          stop.boarded = true;
          s.passengers += stop.passengers;
          s.score += stop.passengers * 55;
          s.toast = `+${stop.passengers} Passengers Boarded! (+${stop.passengers * 55})`;
          s.toastTimer = 2.0;
          playScoreFx(mutedRef.current);
        }
      }

      // Keep sun shadow centered near bus
      sun.position.set(s.busX + 36, 52, 22);
      sun.target.position.set(s.busX, 0, -14);
      sun.target.updateMatrixWorld();

      // 360° Camera modes
      const mode = cameraModeRef.current;
      if (cruising && !orb.dragging && performance.now() - orb.lastDragTime > 1200) {
        orb.targetYaw += dt * 0.28;
        orb.targetPitch = 0.24;
        orb.targetDistance = 12.2;
      } else if (mode === 'chase' && !orb.dragging && performance.now() - orb.lastDragTime > 1800) {
        orb.targetYaw = THREE.MathUtils.lerp(orb.targetYaw, 0, dt * 1.4);
        orb.targetPitch = THREE.MathUtils.lerp(orb.targetPitch, 0.26, dt * 1.4);
        orb.targetDistance = THREE.MathUtils.lerp(orb.targetDistance, 13.5, dt * 1.4);
      }

      orb.yaw = THREE.MathUtils.lerp(orb.yaw, orb.targetYaw, dt * 6);
      orb.pitch = THREE.MathUtils.lerp(orb.pitch, orb.targetPitch, dt * 6);
      orb.distance = THREE.MathUtils.lerp(orb.distance, orb.targetDistance, dt * 6);

      if (mode === 'cockpit' && active) {
        camPos.set(s.busX - 0.45, 2.55, -2.55);
        lookTarget.set(
          s.busX - 0.45 + Math.sin(orb.yaw) * 20,
          2.1 + Math.sin(orb.pitch - 0.26) * 10,
          -28
        );
      } else if (mode === 'overhead' && active) {
        camPos.set(s.busX + Math.sin(orb.yaw) * 10, 26, 12 + Math.cos(orb.yaw) * 10);
        lookTarget.set(s.busX, 0.5, -10);
      } else {
        const horiz = Math.cos(orb.pitch) * orb.distance;
        const vert = Math.sin(orb.pitch) * orb.distance;
        camPos.set(
          s.busX + Math.sin(orb.yaw) * horiz,
          Math.max(1.8, 2.0 + vert),
          Math.cos(orb.yaw) * horiz
        );
        lookTarget.set(s.busX, 1.5, -2.5);
      }

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.12 && active) {
        hudTimer = 0;
        setHud({
          score: Math.round(s.score),
          speedKmh: Math.round(s.speed * 2.4),
          passengers: s.passengers,
          progressPct: Math.min(100, Math.round((s.distance / ROUTE_DISTANCE) * 100)),
          hp: s.hp,
          toast: s.toast,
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

      {/* Top Live 3D HUD (solid rgba — no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2 text-white">
        <div
          className="flex items-center gap-3 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          <span>Score <strong className="font-mono-num text-amber-300">{hud.score}</strong></span>
          <span className="text-white/30">|</span>
          <span><strong className="font-mono-num text-sky-300">{hud.speedKmh}</strong> km/h</span>
          <span className="text-white/30">|</span>
          <span className="inline-flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-emerald-300" />
            <strong className="font-mono-num">{hud.passengers}</strong>
          </span>
        </div>

        <div
          className="flex items-center gap-2 rounded-xl border border-white/20 px-3 py-1.5 text-xs font-bold"
          style={{ backgroundColor: 'rgba(15,23,42,0.85)' }}
        >
          <span className="text-amber-300 font-mono-num">Best {bestScore}</span>
          <span className="text-white/30">|</span>
          <span className="text-rose-300">{'♥'.repeat(Math.max(0, hud.hp))}</span>
        </div>
      </div>

      {/* Progress Bar */}
      {status === 'playing' ? (
        <div className="pointer-events-none absolute top-14 inset-x-4 z-20">
          <div className="h-1.5 rounded-full bg-black/40 overflow-hidden max-w-xs mx-auto border border-white/15">
            <div
              className="h-full bg-amber-400 transition-all duration-150"
              style={{ width: `${hud.progressPct}%` }}
            />
          </div>
          {hud.toast ? (
            <div
              className="mt-2 mx-auto w-fit px-3 py-1 rounded-lg text-[11px] font-bold text-amber-200 border border-amber-400/35"
              style={{ backgroundColor: 'rgba(15,23,42,0.86)' }}
            >
              {hud.toast}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Bottom 360° Camera Dock */}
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

      {/* Start Overlay */}
      {status === 'idle' ? (
        <div className="absolute inset-x-0 bottom-16 z-20 flex flex-col items-center px-4 text-center">
          <div
            className="rounded-2xl border border-white/25 px-5 py-4 text-white max-w-sm shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.88)' }}
          >
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-amber-300 mb-1">
              Real 3D · 360° Camera
            </span>
            <h3 className="font-display text-lg font-bold">Real Bus Driving 3D</h3>
            <p className="text-xs text-white/75 mt-1">
              Drag screen to spin 360°. Use Arrow/WASD or Touch buttons to drive &amp; stop on the green lane.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-sm hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start 3D Drive</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Win / Crash Overlay */}
      {status === 'won' || status === 'crashed' ? (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(2,6,23,0.72)' }}
        >
          <div
            className="rounded-2xl border border-white/25 p-6 text-center text-white max-w-xs w-full shadow-2xl"
            style={{ backgroundColor: 'rgba(15,23,42,0.95)' }}
          >
            <h3
              className={`font-display text-2xl font-bold ${
                status === 'won' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {status === 'won' ? 'Route Complete!' : 'Bus Crashed'}
            </h3>
            <p className="text-xs text-white/75 mt-1">
              Score: <strong className="text-amber-300 font-mono-num">{hud.score}</strong> · Passengers:{' '}
              <strong className="text-sky-300 font-mono-num">{hud.passengers}</strong>
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-sm hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Drive Again</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
