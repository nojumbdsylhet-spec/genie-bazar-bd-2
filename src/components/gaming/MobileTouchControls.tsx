import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCw, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playMoveFx } from '../../lib/gameAudio.ts';

interface MobileTouchControlsProps {
  gameId: string;
  accent?: string;
  accentText?: string;
  muted?: boolean;
}

function dispatchKey(code: string, key: string, type: 'keydown' | 'keyup') {
  window.dispatchEvent(
    new KeyboardEvent(type, {
      code,
      key,
      bubbles: true,
      cancelable: true,
    })
  );
}

const DIRECTIONAL_GAME_IDS = new Set([
  'snake-io',
  'real-bus-driving',
  'perfect-landing',
  'dino-survivor',
  'paper-io',
  'temple-run',
  'shark-evolution',
  'car-racing',
  '2048-puzzle',
  'tetris-classic',
  'brick-breaker',
]);

const ACTION_BUTTON_LABELS: Record<
  string,
  {
    primary: string;
    secondary?: string;
    secondaryKey?: { code: string; key: string };
  }
> = {
  'snake-io': { primary: 'BOOST' },
  'shark-evolution': { primary: 'LUNGE' },
  'car-racing': { primary: 'NITRO' },
  'flying-bird': { primary: 'FLAP' },
  'gold-miner': { primary: 'DROP' },
  'temple-run': {
    primary: 'JUMP',
    secondary: 'SLIDE',
    secondaryKey: { code: 'ArrowDown', key: 'ArrowDown' },
  },
  'tetris-classic': {
    primary: 'DROP',
    secondary: 'ROTATE',
    secondaryKey: { code: 'ArrowUp', key: 'ArrowUp' },
  },
  'real-bus-driving': { primary: 'GAS' },
};

export function hasMobileTouchControls(gameId: string): boolean {
  return DIRECTIONAL_GAME_IDS.has(gameId) || Boolean(ACTION_BUTTON_LABELS[gameId]);
}

export function MobileTouchControls({
  gameId,
  accent = '#38bdf8',
  accentText = '#0f172a',
  muted = false,
}: MobileTouchControlsProps) {
  const heldRef = useRef<Set<string>>(new Set());
  const [activeCodes, setActiveCodes] = useState<string[]>([]);

  const releaseAll = useCallback(() => {
    heldRef.current.forEach((entry) => {
      const [code, key] = entry.split('::');
      dispatchKey(code, key, 'keyup');
    });
    heldRef.current.clear();
    setActiveCodes([]);
  }, []);

  useEffect(() => {
    return () => {
      releaseAll();
    };
  }, [gameId, releaseAll]);

  const needsPad =
    DIRECTIONAL_GAME_IDS.has(gameId) || Boolean(ACTION_BUTTON_LABELS[gameId]);

  if (!needsPad) return null;

  const actionMeta = ACTION_BUTTON_LABELS[gameId];
  const showDpad = DIRECTIONAL_GAME_IDS.has(gameId);

  const pressHandlers = (code: string, key: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore capture errors
      }
      const token = `${code}::${key}`;
      if (!heldRef.current.has(token)) {
        heldRef.current.add(token);
        setActiveCodes((prev) => (prev.includes(code) ? prev : [...prev, code]));
        playMoveFx(muted);
        dispatchKey(code, key, 'keydown');
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      const token = `${code}::${key}`;
      if (heldRef.current.has(token)) {
        heldRef.current.delete(token);
        setActiveCodes((prev) => prev.filter((c) => c !== code));
        dispatchKey(code, key, 'keyup');
      }
    },
    onPointerCancel: () => {
      const token = `${code}::${key}`;
      if (heldRef.current.has(token)) {
        heldRef.current.delete(token);
        setActiveCodes((prev) => prev.filter((c) => c !== code));
        dispatchKey(code, key, 'keyup');
      }
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const dpadBtnStyle = (code: string) =>
    activeCodes.includes(code)
      ? { backgroundColor: accent, color: accentText, borderColor: accent }
      : undefined;

  const dpadBtnClass = (code: string) =>
    `h-12 w-12 sm:h-[52px] sm:w-[52px] rounded-2xl border backdrop-blur-md flex items-center justify-center shadow-md touch-manipulation transition-all duration-75 cursor-pointer ${
      activeCodes.includes(code)
        ? 'scale-92 shadow-inner'
        : 'bg-white/12 border-white/25 text-white hover:bg-white/20'
    }`;

  return (
    <div
      className="select-none touch-none flex items-center justify-between gap-4 px-3.5 py-3 sm:px-6"
      aria-label="On-screen game controls"
    >
      {showDpad ? (
        <div className="grid grid-cols-3 gap-1.5 w-[156px] sm:w-[168px]">
          <div />
          <button
            type="button"
            aria-label="Move Up"
            style={dpadBtnStyle('ArrowUp')}
            className={dpadBtnClass('ArrowUp')}
            {...pressHandlers('ArrowUp', 'ArrowUp')}
          >
            <ArrowUp className="w-5 h-5 stroke-[2.5]" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Move Left"
            style={dpadBtnStyle('ArrowLeft')}
            className={dpadBtnClass('ArrowLeft')}
            {...pressHandlers('ArrowLeft', 'ArrowLeft')}
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
          </button>
          <button
            type="button"
            aria-label="Move Down"
            style={dpadBtnStyle('ArrowDown')}
            className={dpadBtnClass('ArrowDown')}
            {...pressHandlers('ArrowDown', 'ArrowDown')}
          >
            <ArrowDown className="w-5 h-5 stroke-[2.5]" />
          </button>
          <button
            type="button"
            aria-label="Move Right"
            style={dpadBtnStyle('ArrowRight')}
            className={dpadBtnClass('ArrowRight')}
            {...pressHandlers('ArrowRight', 'ArrowRight')}
          >
            <ArrowRight className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>
      ) : (
        <div />
      )}

      {actionMeta ? (
        <div className="flex items-center gap-3">
          {actionMeta.secondary && actionMeta.secondaryKey ? (
            <button
              type="button"
              style={
                activeCodes.includes(actionMeta.secondaryKey.code)
                  ? { backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#ffffff' }
                  : undefined
              }
              className={`h-14 w-14 sm:h-16 sm:w-16 rounded-full border-2 backdrop-blur-md text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 shadow-lg touch-manipulation transition-all duration-75 cursor-pointer ${
                activeCodes.includes(actionMeta.secondaryKey.code)
                  ? 'scale-92'
                  : 'bg-white/15 border-white/35 text-white hover:bg-white/25'
              }`}
              {...pressHandlers(actionMeta.secondaryKey.code, actionMeta.secondaryKey.key)}
            >
              <RotateCw className="w-4 h-4" />
              <span>{actionMeta.secondary}</span>
            </button>
          ) : null}
          <button
            type="button"
            style={{
              backgroundColor: activeCodes.includes('Space') ? '#ffffff' : accent,
              color: activeCodes.includes('Space') ? '#0f172a' : accentText,
              boxShadow: `0 8px 24px -4px ${accent}66`,
            }}
            className={`h-16 w-16 sm:h-[74px] sm:w-[74px] rounded-full border-2 border-white/70 text-xs font-extrabold flex flex-col items-center justify-center gap-0.5 touch-manipulation transition-all duration-75 cursor-pointer ${
              activeCodes.includes('Space') ? 'scale-92' : 'hover:brightness-110'
            }`}
            {...pressHandlers('Space', ' ')}
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>{actionMeta.primary}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
