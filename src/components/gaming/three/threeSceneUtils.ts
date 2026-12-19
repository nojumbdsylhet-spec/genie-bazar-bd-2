import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type Camera3DMode = 'chase' | 'orbit360' | 'cockpit' | 'overhead';

export interface Camera3DModeOption {
  id: Camera3DMode;
  label: string;
}

export const DEFAULT_3D_CAMERA_MODES: Camera3DModeOption[] = [
  { id: 'chase', label: 'Chase' },
  { id: 'orbit360', label: '360° Orbit' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'overhead', label: 'Aerial' },
];

export interface OrbitState {
  yaw: number;
  targetYaw: number;
  pitch: number;
  targetPitch: number;
  distance: number;
  targetDistance: number;
  dragging: boolean;
  lastDragTime: number;
  autoSpin: boolean;
}

export function createOrbitState(
  initialYaw = 0,
  initialPitch = 0.28,
  initialDistance = 12
): OrbitState {
  return {
    yaw: initialYaw,
    targetYaw: initialYaw,
    pitch: initialPitch,
    targetPitch: initialPitch,
    distance: initialDistance,
    targetDistance: initialDistance,
    dragging: false,
    lastDragTime: 0,
    autoSpin: false,
  };
}

export function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const str = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(str)) {
        return true;
      }
    }
    const base = String(gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(base);
  } catch {
    return false;
  }
}

export interface GameRendererBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  envDispose: () => void;
  resize: () => void;
  dispose: (extraTextures?: THREE.Texture[]) => void;
}

export function createGameRenderer(
  container: HTMLElement,
  options?: {
    fov?: number;
    near?: number;
    far?: number;
    fogColor?: number;
    fogNear?: number;
    fogFar?: number;
    exposure?: number;
  }
): GameRendererBundle {
  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 240);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });

  const isSoftwareGl = detectSoftwareGl(renderer);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options?.exposure ?? 1.1;
  renderer.shadowMap.enabled = !isSoftwareGl;
  if (!isSoftwareGl) {
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  const dom = renderer.domElement;
  dom.style.display = 'block';
  dom.style.width = '100%';
  dom.style.height = '100%';
  dom.style.touchAction = 'none';
  dom.style.cursor = 'grab';
  container.innerHTML = '';
  container.appendChild(dom);

  const scene = new THREE.Scene();
  if (typeof options?.fogColor === 'number') {
    scene.fog = new THREE.Fog(
      options.fogColor,
      options.fogNear ?? 45,
      options.fogFar ?? 210
    );
  }

  const camera = new THREE.PerspectiveCamera(
    options?.fov ?? 58,
    width / height,
    options?.near ?? 0.25,
    options?.far ?? 480
  );

  // Studio PBR IBL environment on every device
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmrem.dispose();

  const maxAnisotropy = Math.min(
    isSoftwareGl ? 1 : 4,
    renderer.capabilities.getMaxAnisotropy() || 1
  );

  const envDispose = () => {
    envTarget.dispose();
    if (scene.environment === envTarget.texture) {
      scene.environment = null;
    }
  };

  const resize = () => {
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };

  const dispose = (extraTextures?: THREE.Texture[]) => {
    disposeSceneResources(scene, extraTextures);
    envDispose();
    renderer.dispose();
    if (dom.parentNode === container) {
      container.removeChild(dom);
    }
  };

  return {
    renderer,
    scene,
    camera,
    isSoftwareGl,
    maxAnisotropy,
    envDispose,
    resize,
    dispose,
  };
}

export function createFrameLoop(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  tickFn: (dt: number, elapsed: number) => void
): { stop: () => void } {
  let stopped = false;
  let rafId: number | null = null;
  let timerId: number | null = null;
  let lastTime = performance.now();
  const startTime = lastTime;

  const scheduleNext = () => {
    if (stopped) return;
    if (isSoftwareGl) {
      // Pace software WebGL cleanly so headless/CPU rendering never hangs the UI thread
      timerId = window.setTimeout(() => {
        if (!stopped) {
          rafId = window.requestAnimationFrame(step);
        }
      }, 18);
    } else {
      rafId = window.requestAnimationFrame(step);
    }
  };

  const step = (now: number) => {
    if (stopped) return;
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const elapsed = (now - startTime) / 1000;
    tickFn(dt, elapsed);
    if (isSoftwareGl) {
      try {
        renderer.getContext().flush();
      } catch {
        // ignore flush error
      }
    }
    scheduleNext();
  };

  rafId = window.requestAnimationFrame(step);

  return {
    stop: () => {
      stopped = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    },
  };
}

function disposeMaterialMaps(mat: THREE.Material) {
  const m = mat as unknown as Record<string, unknown>;
  const mapKeys = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'aoMap',
    'emissiveMap',
    'bumpMap',
    'alphaMap',
  ];
  for (const k of mapKeys) {
    const tex = m[k];
    if (tex && typeof (tex as THREE.Texture).dispose === 'function') {
      (tex as THREE.Texture).dispose();
    }
  }
  mat.dispose();
}

export function disposeSceneResources(
  scene: THREE.Scene,
  extraTextures?: THREE.Texture[]
): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (const mat of mesh.material) {
          if (!disposedMats.has(mat)) {
            disposedMats.add(mat);
            disposeMaterialMaps(mat);
          }
        }
      } else if (!disposedMats.has(mesh.material)) {
        disposedMats.add(mesh.material);
        disposeMaterialMaps(mesh.material);
      }
    }
  });

  if (extraTextures) {
    for (const tex of extraTextures) {
      tex.dispose();
    }
  }
}

export function attach360PointerDrag(
  canvas: HTMLCanvasElement,
  orbit: OrbitState,
  options?: {
    minPitch?: number;
    maxPitch?: number;
    minDistance?: number;
    maxDistance?: number;
    onInteract?: () => void;
  }
): () => void {
  const minPitch = options?.minPitch ?? 0.08;
  const maxPitch = options?.maxPitch ?? 1.25;
  const minDist = options?.minDistance ?? 5;
  const maxDist = options?.maxDistance ?? 28;

  let activePointerId: number | null = null;
  let lastX = 0;
  let lastY = 0;

  const onPointerDown = (e: PointerEvent) => {
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    orbit.dragging = true;
    orbit.lastDragTime = performance.now();
    canvas.style.cursor = 'grabbing';
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture failure
    }
    options?.onInteract?.();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId || !orbit.dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    orbit.targetYaw -= dx * 0.0085;
    orbit.targetPitch = THREE.MathUtils.clamp(
      orbit.targetPitch + dy * 0.006,
      minPitch,
      maxPitch
    );
    orbit.lastDragTime = performance.now();
  };

  const release = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    orbit.dragging = false;
    orbit.lastDragTime = performance.now();
    canvas.style.cursor = 'grab';
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    orbit.targetDistance = THREE.MathUtils.clamp(
      orbit.targetDistance + e.deltaY * 0.012,
      minDist,
      maxDist
    );
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', release);
    canvas.removeEventListener('pointercancel', release);
    canvas.removeEventListener('wheel', onWheel);
  };
}

/* -------------------------------------------------------------------------- */
/* Procedural PBR Canvas Textures (zero external network fetches)             */
/* -------------------------------------------------------------------------- */

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createAsphaltTexture(
  maxAnisotropy: number,
  lanes = 4,
  repeatY = 12
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#242933';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 28 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Darker tire wear tracks per lane
  const laneW = (512 - 48) / lanes;
  ctx.fillStyle = 'rgba(10,12,18,0.22)';
  for (let l = 0; l < lanes; l++) {
    const cx = 24 + laneW * (l + 0.5);
    ctx.fillRect(cx - laneW * 0.24, 0, 14, 512);
    ctx.fillRect(cx + laneW * 0.24 - 14, 0, 14, 512);
  }

  // Outer shoulders + rumble strips
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(490, 0, 8, 512);

  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#ef4444' : '#f8fafc';
    ctx.fillRect(0, y, 12, 64);
    ctx.fillRect(500, y, 12, 64);
  }

  // Dashed lane lines
  for (let l = 1; l < lanes; l++) {
    const x = 24 + l * laneW;
    const isCenter = lanes === 4 && l === 2;
    ctx.fillStyle = isCenter ? '#facc15' : '#e2e8f0';
    if (isCenter) {
      ctx.fillRect(x - 5, 0, 4, 512);
      ctx.fillRect(x + 2, 0, 4, 512);
    } else {
      for (let y = 16; y < 512; y += 128) {
        ctx.fillRect(x - 3, y, 6, 72);
      }
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 1, repeatY);
}

export function createGrassTexture(
  maxAnisotropy: number,
  repeatX = 12,
  repeatY = 12,
  tint: 'meadow' | 'jungle' | 'valley' = 'meadow'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const palette =
    tint === 'jungle'
      ? ['#244a2a', '#2d5c33', '#1c3b20']
      : tint === 'valley'
      ? ['#3b6b35', '#477d3f', '#2f592a']
      : ['#367038', '#418243', '#2e6130'];

  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, 256, 256);

  // Mowing / field bands
  ctx.fillStyle = palette[1];
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 32, 256);
  }

  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = i % 3 === 0 ? palette[2] : i % 2 === 0 ? palette[1] : '#589e4e';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 4);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, repeatX, repeatY);
}

export function createStoneTexture(
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 16
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Dark recessed mortar
  ctx.fillStyle = '#3b3328';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 4;
  const cols = 3;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 5;
      const y = r * rh + 5;
      const shade = 128 + Math.floor(Math.random() * 32);
      ctx.fillStyle = `rgb(${shade + 14},${shade + 2},${shade - 22})`;
      ctx.fillRect(x, y, cw - 10, rh - 10);

      // Subtle bevel highlight
      ctx.fillStyle = 'rgba(255,244,214,0.12)';
      ctx.fillRect(x, y, cw - 10, 6);
      // Moss speck
      if (Math.random() > 0.55) {
        ctx.fillStyle = 'rgba(65,112,48,0.45)';
        ctx.fillRect(x + 4, y + rh - 22, 26, 12);
      }
    }
  }

  // Surface speckles
  for (let i = 0; i < 3500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,240,200,0.08)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }

  // Subtle golden runner lane guides
  ctx.fillStyle = 'rgba(245, 198, 72, 0.25)';
  ctx.fillRect(168, 0, 5, 512);
  ctx.fillRect(340, 0, 5, 512);

  return finalizeColorTexture(canvas, maxAnisotropy, repeatX, repeatY);
}

export function createBuildingFacadeTexture(
  maxAnisotropy: number,
  wallHex: string,
  litColor = '#fde68a'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle horizontal floor bands
  const cols = 6;
  const rows = 14;
  const padX = 8;
  const padY = 8;
  const ww = (256 - padX * (cols + 1)) / cols;
  const wh = (512 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, r * (wh + padY), 256, 3);
    for (let c = 0; c < cols; c++) {
      const x = padX + c * (ww + padX);
      const y = padY + r * (wh + padY);
      const roll = Math.random();
      if (roll > 0.68) {
        ctx.fillStyle = litColor;
      } else if (roll > 0.35) {
        ctx.fillStyle = '#38bdf8';
      } else {
        ctx.fillStyle = '#0f172a';
      }
      ctx.globalAlpha = roll > 0.68 ? 0.8 : 0.72;
      ctx.fillRect(x, y, ww, wh);
      ctx.globalAlpha = 1;
      // Glass reflection diagonal
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 2, y + 2, ww * 0.45, wh * 0.4);
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 1, 1);
}

export function createRunwayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#252b34';
  ctx.fillRect(0, 0, 512, 1024);

  // Grain
  for (let i = 0; i < 8000; i++) {
    const s = 30 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${s},${s + 4},${s + 8})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 1024, 2, 2);
  }

  // Skid marks near touchdown
  ctx.fillStyle = 'rgba(10,10,14,0.35)';
  ctx.fillRect(195, 520, 26, 290);
  ctx.fillRect(291, 520, 26, 290);

  // White side stripes
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(20, 0, 12, 1024);
  ctx.fillRect(480, 0, 12, 1024);

  // Threshold piano keys (both ends)
  for (let i = 0; i < 8; i++) {
    const x = 56 + i * 52;
    ctx.fillRect(x, 24, 30, 88);
    ctx.fillRect(x, 912, 30, 88);
  }

  // Runway number
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('27', 256, 865);
  ctx.save();
  ctx.translate(256, 175);
  ctx.rotate(Math.PI);
  ctx.fillText('09', 0, 0);
  ctx.restore();

  // Centerline dashes
  for (let y = 230; y < 780; y += 64) {
    ctx.fillRect(249, y, 14, 38);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSkyDome(
  topColor = '#0c4a6e',
  horizonColor = '#bae6fd',
  bottomColor = '#f1f5f9',
  sunDir = new THREE.Vector3(0.45, 0.35, -0.82)
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topColor);
  grad.addColorStop(0.48, horizonColor);
  grad.addColorStop(0.55, bottomColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const skyGeo = new THREE.SphereGeometry(320, 28, 18);
  const skyMat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);

  // Subtle glowing sun disc attached to sky dome
  const sunGeo = new THREE.SphereGeometry(14, 16, 16);
  const sunMat = new THREE.MeshBasicMaterial({ color: '#fef9c3', fog: false });
  const sun = new THREE.Mesh(sunGeo, sunMat);
  sun.position.copy(sunDir.clone().normalize().multiplyScalar(275));
  sky.add(sun);

  return sky;
}

export function addOutdoorLighting(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  options?: {
    skyColor?: number;
    groundColor?: number;
    sunColor?: number;
    sunIntensity?: number;
    hemiIntensity?: number;
    sunPos?: [number, number, number];
    shadowRange?: number;
  }
): THREE.DirectionalLight {
  const hemi = new THREE.HemisphereLight(
    options?.skyColor ?? 0xbae6fd,
    options?.groundColor ?? 0x3b5933,
    options?.hemiIntensity ?? 1.0
  );
  hemi.position.set(0, 80, 0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(
    options?.sunColor ?? 0xfff7ed,
    options?.sunIntensity ?? 2.0
  );
  const [sx, sy, sz] = options?.sunPos ?? [28, 48, 24];
  sun.position.set(sx, sy, sz);
  if (!isSoftwareGl) {
    sun.castShadow = true;
    const r = options?.shadowRange ?? 36;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -r;
    sun.shadow.camera.right = r;
    sun.shadow.camera.top = r;
    sun.shadow.camera.bottom = -r;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun);

  // Cool rim / fill light opposite sun for crisp PBR silhouettes
  const fill = new THREE.DirectionalLight(0x93c5fd, 0.55);
  fill.position.set(-22, 16, -24);
  scene.add(fill);

  return sun;
}

/* -------------------------------------------------------------------------- */
/* Composite Procedural 3D Models (multi-part PBR groups)                     */
/* -------------------------------------------------------------------------- */

function makeWheel(radius: number, width: number, rimColor = 0xe2e8f0): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    roughness: 0.85,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.25,
    metalness: 0.85,
  });
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 20),
    tireMat
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 14),
    rimMat
  );
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.06, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.9 })
  );
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  return wheel;
}

export function buildBusModel(): {
  group: THREE.Group;
  wheels: THREE.Object3D[];
} {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    metalness: 0.25,
    roughness: 0.32,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    metalness: 0.2,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.1,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1,
    transparent: true,
    opacity: 0.86,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 1.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.6,
  });

  // Lower chassis skirt
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.95, 6.8), bodyMat);
  lower.position.y = 0.95;
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  // Dark livery band
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 6.82), stripeMat);
  band.position.y = 1.48;
  group.add(band);

  // Upper cabin body
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.45, 6.72), whiteMat);
  upper.position.y = 2.25;
  upper.castShadow = true;
  group.add(upper);

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.18, 6.4), whiteMat);
  roof.position.y = 3.04;
  group.add(roof);

  // AC units on roof
  for (const z of [-1.4, 1.1]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 1.25), metalMat);
    ac.position.set(0, 3.22, z);
    ac.castShadow = true;
    group.add(ac);
  }

  // Panoramic side windows
  for (const xSide of [-1.22, 1.22]) {
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 5.75), glassMat);
    sideGlass.position.set(xSide, 2.22, 0.05);
    group.add(sideGlass);
    // Window pillars
    for (let z = -2.2; z <= 2.2; z += 1.1) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.98, 0.12), stripeMat);
      pillar.position.set(xSide, 2.22, z);
      group.add(pillar);
    }
  }

  // Front windshield (-Z is forward)
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.15, 0.08), glassMat);
  frontGlass.position.set(0, 2.15, -3.37);
  group.add(frontGlass);

  // LED destination header sign
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 64;
  const sctx = signCanvas.getContext('2d')!;
  sctx.fillStyle = '#09090b';
  sctx.fillRect(0, 0, 256, 64);
  sctx.fillStyle = '#facc15';
  sctx.font = 'bold 34px monospace';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillText('EXPRESS 3D', 128, 34);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const destSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.34),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  destSign.position.set(0, 2.86, -3.38);
  destSign.rotation.y = Math.PI;
  group.add(destSign);

  // Rear window + bumper
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 0.08), glassMat);
  rearGlass.position.set(0, 2.28, 3.37);
  group.add(rearGlass);

  for (const z of [-3.46, 3.46]) {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.28, 0.22), metalMat);
    bumper.position.set(0, 0.56, z);
    group.add(bumper);
  }

  // Headlights & taillights
  for (const x of [-0.88, 0.88]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.08), headMat);
    hl.position.set(x, 0.92, -3.41);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.08), tailMat);
    tl.position.set(x, 0.98, 3.41);
    group.add(tl);
  }

  // Side mirrors on arms
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.07), stripeMat);
    arm.position.set(s * 1.35, 2.15, -3.05);
    group.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.16), stripeMat);
    mirror.position.set(s * 1.5, 2.02, -3.05);
    group.add(mirror);
  }

  // 4 Wheels
  const wheelCoords: [number, number, number][] = [
    [-1.22, 0.52, -2.05],
    [1.22, 0.52, -2.05],
    [-1.22, 0.52, 2.05],
    [1.22, 0.52, 2.05],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = makeWheel(0.52, 0.36);
    w.position.set(wx, wy, wz);
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels };
}

export function buildSportsCarModel(
  bodyColor = 0xef4444,
  stripeColor = 0xf8fafc
): {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  flames: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const flames: THREE.Mesh[] = [];

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: 0.65,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeColor,
    roughness: 0.28,
    metalness: 0.3,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.45,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.06,
    metalness: 0.2,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.0,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
  });

  // Main wide low chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.56, 4.45), paintMat);
  chassis.position.y = 0.56;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Sloped nose hood (-Z forward)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.34, 1.35), paintMat);
  nose.position.set(0, 0.62, -1.78);
  nose.rotation.x = 0.14;
  nose.castShadow = true;
  group.add(nose);

  // Center racing stripes
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 4.46), stripeMat);
  stripe.position.set(0, 0.85, 0);
  group.add(stripe);

  // Aerodynamic cabin canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.54, 2.02), glassMat);
  cabin.position.set(0, 1.05, 0.15);
  cabin.castShadow = true;
  group.add(cabin);

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.1, 1.25), paintMat);
  roof.position.set(0, 1.32, 0.25);
  group.add(roof);

  // Front splitter + rear diffuser
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.1, 0.45), carbonMat);
  splitter.position.set(0, 0.26, -2.35);
  group.add(splitter);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.2, 0.35), carbonMat);
  diffuser.position.set(0, 0.3, 2.22);
  group.add(diffuser);

  // GT rear wing spoiler on twin struts
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.08, 0.48), carbonMat);
  wing.position.set(0, 1.26, 2.02);
  wing.rotation.x = 0.1;
  wing.castShadow = true;
  group.add(wing);

  for (const sx of [-0.62, 0.62]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.2), carbonMat);
    strut.position.set(sx, 1.02, 1.98);
    group.add(strut);
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.56), paintMat);
    endplate.position.set(sx * 1.72, 1.26, 2.02);
    group.add(endplate);
  }

  // Headlights & wide LED tail bar
  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), headMat);
    hl.position.set(sx, 0.64, -2.42);
    group.add(hl);
  }
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 0.08), tailMat);
  tailBar.position.set(0, 0.68, 2.25);
  group.add(tailBar);

  // Twin exhaust + nitro flames
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
  });
  for (const sx of [-0.45, 0.45]) {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.25, 10),
      carbonMat
    );
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, 0.34, 2.34);
    group.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.15, 10), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(sx, 0.34, 2.95);
    flame.visible = false;
    group.add(flame);
    flames.push(flame);
  }

  // 4 Wheels
  const wheelCoords: [number, number, number][] = [
    [-1.08, 0.39, -1.36],
    [1.08, 0.39, -1.36],
    [-1.08, 0.39, 1.32],
    [1.08, 0.39, 1.32],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = makeWheel(0.39, 0.3, 0xfbbf24);
    w.position.set(wx, wy, wz);
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels, flames };
}

export function buildTrafficCarModel(
  color: number,
  kind: 'sedan' | 'suv' | 'van' = 'sedan'
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.35,
    roughness: 0.36,
    clearcoat: 0.7,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.5,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef9c3,
    emissiveIntensity: 1.4,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.4,
  });

  const length = kind === 'van' ? 4.8 : kind === 'suv' ? 4.35 : 4.05;
  const width = kind === 'van' ? 1.98 : 1.88;
  const lowerH = kind === 'van' ? 0.9 : 0.62;
  const upperH = kind === 'van' ? 0.95 : kind === 'suv' ? 0.68 : 0.52;

  const lower = new THREE.Mesh(new THREE.BoxGeometry(width, lowerH, length), bodyMat);
  lower.position.y = 0.36 + lowerH / 2;
  lower.castShadow = true;
  group.add(lower);

  const upperLen = kind === 'van' ? length * 0.9 : kind === 'suv' ? length * 0.68 : length * 0.5;
  const upper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.88, upperH, upperLen),
    bodyMat
  );
  upper.position.set(0, 0.36 + lowerH + upperH / 2 - 0.04, kind === 'van' ? 0.08 : 0.18);
  upper.castShadow = true;
  group.add(upper);

  const glassBand = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.9, upperH * 0.68, upperLen * 0.96),
    glassMat
  );
  glassBand.position.copy(upper.position);
  group.add(glassBand);

  // Lights
  for (const sx of [-width * 0.34, width * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headMat);
    hl.position.set(sx, 0.62, -length / 2 - 0.02);
    group.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), tailMat);
    tl.position.set(sx, 0.66, length / 2 + 0.02);
    group.add(tl);
  }

  const wz = length * 0.3;
  for (const [wx, wy, cz] of [
    [-width / 2, 0.35, -wz],
    [width / 2, 0.35, -wz],
    [-width / 2, 0.35, wz],
    [width / 2, 0.35, wz],
  ]) {
    const w = makeWheel(0.35, 0.24, 0xcbd5e1);
    w.position.set(wx, wy, cz);
    group.add(w);
  }

  return group;
}

export function buildPlaneModel(): {
  group: THREE.Group;
  propeller: THREE.Group;
} {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.35,
    roughness: 0.26,
    clearcoat: 0.9,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    metalness: 0.4,
    roughness: 0.25,
    clearcoat: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1,
    transparent: true,
    opacity: 0.82,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.35,
    metalness: 0.85,
  });

  // Fuselage (-Z is nose forward)
  const fuselage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.56, 4.4, 16),
    bodyMat
  );
  fuselage.rotation.x = Math.PI / 2;
  fuselage.castShadow = true;
  group.add(fuselage);

  // Tail cone
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.2, 16), bodyMat);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.z = 3.3;
  tailCone.castShadow = true;
  group.add(tailCone);

  // Nose cowl
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.56, 0.85, 16), accentMat);
  cowl.rotation.x = Math.PI / 2;
  cowl.position.z = -2.6;
  group.add(cowl);

  // Racing side stripes
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 3.8), accentMat);
  stripe.position.set(0, 0.02, 0.1);
  group.add(stripe);

  // Cockpit canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), glassMat);
  canopy.scale.set(0.9, 0.72, 2.1);
  canopy.position.set(0, 0.54, -0.45);
  group.add(canopy);

  // Main wings
  const wing = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.14, 1.32), bodyMat);
  wing.position.set(0, 0.16, -0.35);
  wing.castShadow = true;
  group.add(wing);

  const wingTipL = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  wingTipL.position.set(-4.35, 0.22, -0.35);
  group.add(wingTipL);

  const wingTipR = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  wingTipR.position.set(4.35, 0.22, -0.35);
  group.add(wingTipR);

  // Wing stripe decals
  const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.16, 0.28), accentMat);
  wingStripe.position.set(0, 0.16, -0.02);
  group.add(wingStripe);

  // Tail fin & horizontal stabilizer
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.65, 1.15), accentMat);
  vFin.position.set(0, 0.88, 3.65);
  vFin.castShadow = true;
  group.add(vFin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.1, 0.78), bodyMat);
  hStab.position.set(0, 0.2, 3.68);
  group.add(hStab);

  // Landing gear (tricycle)
  const gearCoords: [number, number, number][] = [
    [0, -0.78, -2.05],
    [-1.15, -0.72, -0.05],
    [1.15, -0.72, -0.05],
  ];
  for (const [gx, gy, gz] of gearCoords) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 8), metalMat);
    strut.position.set(gx, gy + 0.34, gz);
    group.add(strut);
    const wheel = makeWheel(0.22, 0.16, 0x94a3b8);
    wheel.position.set(gx, gy, gz);
    group.add(wheel);
  }

  // Spinning 3-blade propeller
  const propeller = new THREE.Group();
  propeller.position.set(0, 0, -3.12);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.45, 12), accentMat);
  spinner.rotation.x = -Math.PI / 2;
  propeller.add(spinner);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.3,
    metalness: 0.7,
  });
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.04), bladeMat);
    blade.position.set(0, 0, 0);
    blade.rotation.z = (i * Math.PI * 2) / 3;
    blade.geometry.translate(0, 0.56, 0);
    propeller.add(blade);
  }
  const blurDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.18, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
    })
  );
  propeller.add(blurDisc);
  group.add(propeller);

  return { group, propeller };
}

export function buildTempleRunnerModel(): {
  group: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  scarf: THREE.Mesh;
} {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.86, 0.42), shirtMat);
  torso.position.y = 1.32;
  torso.castShadow = true;
  group.add(torso);

  // Explorer backpack (clearly visible from chase camera)
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.3), packMat);
  pack.position.set(0, 1.36, 0.34);
  pack.castShadow = true;
  group.add(pack);

  // Head + explorer hat
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), skinMat);
  head.position.y = 2.02;
  head.castShadow = true;
  group.add(head);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.06, 16), hatMat);
  brim.position.y = 2.22;
  group.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.22, 14), hatMat);
  crown.position.y = 2.34;
  group.add(crown);

  // Flowing red scarf
  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.08, 0.85),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })
  );
  scarf.position.set(0, 1.72, 0.56);
  group.add(scarf);

  const makeLimb = (w: number, h: number, mat: THREE.Material, footMat?: THREE.Material) => {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
    m.position.y = -h / 2;
    m.castShadow = true;
    pivot.add(m);
    if (footMat) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(w * 1.15, 0.2, w * 1.5), footMat);
      boot.position.set(0, -h + 0.05, -0.08);
      pivot.add(boot);
    }
    return pivot;
  };

  const leftArm = makeLimb(0.2, 0.72, skinMat);
  leftArm.position.set(-0.46, 1.66, 0);
  group.add(leftArm);

  const rightArm = makeLimb(0.2, 0.72, skinMat);
  rightArm.position.set(0.46, 1.66, 0);
  group.add(rightArm);

  const leftLeg = makeLimb(0.24, 0.84, pantsMat, bootMat);
  leftLeg.position.set(-0.19, 0.88, 0);
  group.add(leftLeg);

  const rightLeg = makeLimb(0.24, 0.84, pantsMat, bootMat);
  rightLeg.position.set(0.19, 0.88, 0);
  group.add(rightLeg);

  return { group, leftArm, rightArm, leftLeg, rightLeg, scarf };
}

export function buildTreeModel(kind: 'pine' | 'city' = 'city'): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 8), trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  tree.add(trunk);

  if (kind === 'pine') {
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.55 - i * 0.35, 2.2, 9),
        leafMat
      );
      cone.position.y = 2.6 + i * 1.25;
      cone.castShadow = true;
      tree.add(cone);
    }
  } else {
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.82 });
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), leafMat1);
    crown1.position.set(0, 3.1, 0);
    crown1.castShadow = true;
    tree.add(crown1);
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), leafMat2);
    crown2.position.set(0.6, 3.6, 0.4);
    tree.add(crown2);
    const crown3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), leafMat2);
    crown3.position.set(-0.6, 3.3, -0.35);
    tree.add(crown3);
  }
  return tree;
}
