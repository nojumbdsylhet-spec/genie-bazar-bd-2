import { Compass, RotateCw, Sparkles } from 'lucide-react';
import { useCallback, useRef, useState, type ReactNode } from 'react';

type ViewPreset = 'flat' | 'table3d' | 'iso' | 'orbit';

interface Stage360ShellProps {
  accent: string;
  accentText: string;
  title: string;
  children: ReactNode;
}

/**
 * Lightweight hardware-accelerated 360° 3D Perspective Studio wrapper
 * for board, puzzle, card, word, and classic arcade games so players can
 * tilt, spin 360° horizontally, zoom, and switch camera angles without
 * slowing down mobile devices or breaking existing click/touch interactions.
 */
export function Stage360Shell({
  accent,
  accentText,
  title,
  children,
}: Stage360ShellProps) {
  const [preset, setPreset] = useState<ViewPreset>('flat');
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [showControls, setShowControls] = useState(false);

  const draggingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });

  const applyPreset = useCallback((p: ViewPreset) => {
    setPreset(p);
    if (p === 'flat') {
      setYaw(0);
      setPitch(0);
      setZoom(1);
    } else if (p === 'table3d') {
      setYaw(0);
      setPitch(24);
      setZoom(0.95);
    } else if (p === 'iso') {
      setYaw(-22);
      setPitch(28);
      setZoom(0.92);
    } else if (p === 'orbit') {
      setYaw(18);
      setPitch(18);
      setZoom(0.96);
    }
  }, []);

  const handleOrbitStart = (e: React.PointerEvent) => {
    draggingRef.current = true;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleOrbitMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    setPreset('orbit');
    setYaw((prev) => ((prev + dx * 0.75 + 540) % 360) - 180);
    setPitch((prev) => Math.max(-35, Math.min(52, prev - dy * 0.45)));
  };

  const handleOrbitEnd = () => {
    draggingRef.current = false;
  };

  const is3D = preset !== 'flat' || yaw !== 0 || pitch !== 0 || zoom !== 1;

  return (
    <div className="space-y-2.5">
      {/* 360° Perspective Viewport */}
      <div
        className="relative rounded-2xl overflow-visible py-1"
        style={{
          perspective: '1350px',
          perspectiveOrigin: '50% 42%',
        }}
      >
        <div
          className="transition-transform duration-300 ease-out will-change-transform rounded-2xl"
          style={{
            transform: is3D
              ? `rotateX(${pitch}deg) rotateY(${yaw}deg) scale(${zoom})`
              : 'none',
            transformStyle: 'preserve-3d',
            boxShadow: is3D
              ? `0 26px 50px -12px rgba(0,0,0,0.65), 0 0 0 1px ${accent}44`
              : undefined,
          }}
        >
          {children}
        </div>
      </div>

      {/* Compact 360° Camera Switcher Bar (zero interference with game clicks) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/12 bg-black/35 px-3 py-2 text-white">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/80 mr-1">
            <Compass className="w-3.5 h-3.5" style={{ color: accent }} />
            <span>360° View</span>
          </span>
          {(
            [
              { id: 'flat', label: 'Flat' },
              { id: 'table3d', label: '3D Table' },
              { id: 'iso', label: 'Isometric' },
              { id: 'orbit', label: '360° Spin' },
            ] as { id: ViewPreset; label: string }[]
          ).map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => applyPreset(item.id)}
                style={active ? { backgroundColor: accent, color: accentText } : undefined}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  active ? 'shadow-sm' : 'bg-white/10 text-white/85 hover:bg-white/20'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowControls((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
          >
            <Sparkles className="w-3 h-3" style={{ color: accent }} />
            <span>{showControls ? 'Hide Dial' : 'Rotate 360°'}</span>
          </button>
          {is3D ? (
            <button
              type="button"
              onClick={() => applyPreset('flat')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/12 hover:bg-white/22 text-[11px] font-semibold cursor-pointer"
              title={`Reset ${title} camera`}
            >
              <RotateCw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Optional drag-pad + sliders for full 360° Yaw / Pitch / Zoom */}
      {showControls ? (
        <div className="rounded-xl border border-white/15 bg-black/45 p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-white">
          <div
            onPointerDown={handleOrbitStart}
            onPointerMove={handleOrbitMove}
            onPointerUp={handleOrbitEnd}
            onPointerCancel={handleOrbitEnd}
            className="touch-none select-none cursor-grab active:cursor-grabbing px-3.5 py-2 rounded-lg border border-dashed border-white/30 bg-white/8 text-[11px] font-semibold"
          >
            Drag here to spin 360° ({Math.round(yaw)}° / {Math.round(pitch)}°)
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[11px]">
              <span>Yaw</span>
              <input
                type="range"
                min={-180}
                max={180}
                value={yaw}
                onChange={(e) => {
                  setPreset('orbit');
                  setYaw(Number(e.target.value));
                }}
                className="w-20 accent-sky-400"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px]">
              <span>Tilt</span>
              <input
                type="range"
                min={-35}
                max={52}
                value={pitch}
                onChange={(e) => {
                  setPreset('orbit');
                  setPitch(Number(e.target.value));
                }}
                className="w-16 accent-amber-400"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px]">
              <span>Zoom</span>
              <input
                type="range"
                min={0.78}
                max={1.12}
                step={0.02}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-16 accent-emerald-400"
              />
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
