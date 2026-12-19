import { Camera, ChevronDown, ChevronUp, Compass, RotateCw } from 'lucide-react';
import { useState } from 'react';
import {
  DEFAULT_3D_CAMERA_MODES,
  type Camera3DMode,
  type Camera3DModeOption,
} from './threeSceneUtils.ts';

interface Camera3DDockProps {
  mode: Camera3DMode;
  onModeChange: (mode: Camera3DMode) => void;
  onReset360: () => void;
  accent?: string;
  accentText?: string;
  modes?: Camera3DModeOption[];
}

/**
 * Compact collapsible bottom dock for 3D camera switching & 360° view reset.
 * Uses solid translucent rgba backgrounds (zero backdrop-filter over WebGL canvas).
 */
export function Camera3DDock({
  mode,
  onModeChange,
  onReset360,
  accent = '#38bdf8',
  accentText = '#0f172a',
  modes = DEFAULT_3D_CAMERA_MODES,
}: Camera3DDockProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center px-3">
      {open ? (
        <div
          className="pointer-events-auto mb-2 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-white/20 px-2.5 py-2 shadow-xl"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
        >
          {modes.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onModeChange(item.id)}
                style={active ? { backgroundColor: accent, color: accentText } : undefined}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'shadow-sm'
                    : 'bg-white/10 text-white/90 hover:bg-white/20'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onReset360}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/22 text-white text-[11px] font-semibold cursor-pointer"
            title="Reset 360° camera angle"
          >
            <RotateCw className="w-3 h-3" />
            <span>Reset 360°</span>
          </button>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-lg cursor-pointer hover:brightness-110 transition-all"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
      >
        <Camera className="w-3.5 h-3.5" style={{ color: accent }} />
        <span>360° Camera</span>
        <Compass className="w-3.5 h-3.5 text-white/65" />
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-white/75" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5 text-white/75" />
        )}
      </button>
    </div>
  );
}
