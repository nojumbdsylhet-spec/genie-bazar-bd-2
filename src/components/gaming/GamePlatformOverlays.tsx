import {
  Clock,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { GameMeta } from '../../types.ts';
import type { GameThemeMeta } from './gameArtworkMap.ts';

export function formatSessionTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface GameLoadingOverlayProps {
  game: GameMeta;
  theme: GameThemeMeta;
  logoSrc?: string;
  progress: number;
  onSkip: () => void;
}

export function GameLoadingOverlay({
  game,
  theme,
  logoSrc,
  progress,
  onSkip,
}: GameLoadingOverlayProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${game.name}`}
      onClick={onSkip}
      className="absolute inset-0 z-40 flex flex-col items-center justify-center p-5 sm:p-8 text-white cursor-pointer select-none overflow-hidden"
      style={{
        background: `radial-gradient(circle at 50% 35%, ${theme.barBg} 0%, ${theme.stageBg} 68%, #020617 100%)`,
      }}
    >
      {/* Subtle atmospheric glow orbs */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full opacity-25 blur-3xl"
        style={{ backgroundColor: theme.accent }}
      />
      <div
        className="pointer-events-none absolute -bottom-24 right-1/4 w-64 h-64 rounded-full opacity-15 blur-3xl"
        style={{ backgroundColor: theme.accent }}
      />

      <div className="relative z-10 w-full max-w-sm flex flex-col items-center text-center gb-game-pop">
        {/* Existing Unchanged Game Logo */}
        <div
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-3xl overflow-hidden shadow-2xl border-2 gb-game-float mb-5"
          style={{
            borderColor: theme.accent,
            boxShadow: `0 0 40px -6px ${theme.accent}88, 0 20px 35px -12px rgba(0,0,0,0.75)`,
          }}
        >
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={`${game.name} logo`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center font-display font-bold text-lg px-2"
              style={{ backgroundColor: theme.barBg }}
            >
              <Gamepad2 className="w-10 h-10" style={{ color: theme.accent }} />
            </div>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold uppercase tracking-wider mb-2.5">
          <span>{game.genre}</span>
          <span className="opacity-50">·</span>
          <span className="inline-flex items-center gap-0.5 text-amber-300">
            <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
            {theme.rating}
          </span>
        </div>

        <h3
          className="font-display text-xl sm:text-2xl font-bold tracking-tight"
          style={{ color: theme.accent }}
        >
          {game.name}
        </h3>
        <p className="text-xs sm:text-sm text-white/75 mt-1.5 max-w-xs leading-relaxed">
          {game.controlsHint}
        </p>

        {/* Smooth shimmer loading bar */}
        <div className="w-full mt-6 space-y-2">
          <div className="h-2.5 w-full rounded-full bg-white/12 overflow-hidden border border-white/15 p-0.5">
            <div
              className="h-full rounded-full transition-all duration-150 ease-out gb-game-shimmer"
              style={{
                width: `${clamped}%`,
                backgroundImage: `linear-gradient(90deg, ${theme.accent}, #ffffffcc, ${theme.accent})`,
                boxShadow: `0 0 12px ${theme.accent}`,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono-num text-white/70">
            <span>{clamped < 100 ? 'Preparing arena...' : 'Ready!'}</span>
            <span className="font-bold text-white">{clamped}%</span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSkip();
          }}
          style={{ backgroundColor: theme.accent, color: theme.accentText }}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-lg hover:brightness-110 active:scale-95 transition-all cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{clamped < 100 ? 'Tap to Launch Now' : 'Start Playing'}</span>
        </button>
      </div>
    </div>
  );
}

interface GamePauseOverlayProps {
  game: GameMeta;
  theme: GameThemeMeta;
  logoSrc?: string;
  elapsedSec: number;
  bestScore: number;
  muted: boolean;
  isFullscreen: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onExit: () => void;
}

export function GamePauseOverlay({
  game,
  theme,
  logoSrc,
  elapsedSec,
  bestScore,
  muted,
  isFullscreen,
  onResume,
  onRestart,
  onToggleMute,
  onToggleFullscreen,
  onExit,
}: GamePauseOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${game.name} paused`}
      className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md gb-game-fade-in overflow-y-auto"
    >
      <div
        className="w-full max-w-sm rounded-3xl border border-white/20 p-5 sm:p-6 text-white shadow-2xl gb-game-pop"
        style={{
          background: `linear-gradient(160deg, ${theme.barBg}f5 0%, ${theme.stageBg}f8 100%)`,
          boxShadow: `0 25px 60px -15px rgba(0,0,0,0.8), 0 0 0 1px ${theme.accent}33`,
        }}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={game.name}
                className="w-12 h-12 rounded-2xl object-cover border border-white/25 shrink-0 shadow-md"
              />
            ) : (
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${theme.accent}25` }}
              >
                <Pause className="w-6 h-6" style={{ color: theme.accent }} />
              </div>
            )}
            <div className="min-w-0">
              <span
                className="text-[10px] font-bold uppercase tracking-widest block"
                style={{ color: theme.accent }}
              >
                Game Paused
              </span>
              <h3 className="font-display text-lg font-bold truncate">{game.name}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label="Close pause menu"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Session Stats */}
        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <div className="rounded-2xl bg-black/25 border border-white/10 px-3.5 py-2.5">
            <span className="text-[10px] uppercase tracking-wider text-white/60 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Session Time
            </span>
            <span className="font-mono-num text-lg font-bold text-white mt-0.5 block">
              {formatSessionTimer(elapsedSec)}
            </span>
          </div>
          <div className="rounded-2xl bg-black/25 border border-white/10 px-3.5 py-2.5">
            <span className="text-[10px] uppercase tracking-wider text-white/60 flex items-center gap-1">
              <Trophy className="w-3 h-3 text-amber-300" />
              Best Score
            </span>
            <span className="font-mono-num text-lg font-bold text-amber-300 mt-0.5 block">
              {bestScore.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            style={{ backgroundColor: theme.accent, color: theme.accentText }}
            className="w-full h-11 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Game</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full h-11 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 font-semibold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Game</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onToggleMute}
              className="h-10 rounded-xl bg-white/8 hover:bg-white/18 border border-white/12 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{muted ? 'Sound Off' : 'Sound On'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="h-10 rounded-xl bg-white/8 hover:bg-white/18 border border-white/12 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
              <span>{isFullscreen ? 'Exit Full' : 'Full Screen'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="w-full h-10 rounded-xl bg-transparent hover:bg-rose-500/20 border border-white/12 hover:border-rose-400/40 text-xs font-semibold text-white/80 hover:text-rose-200 transition-all cursor-pointer"
          >
            Exit to All Games
          </button>
        </div>

        <p className="mt-4 pt-3 border-t border-white/10 text-[11px] text-white/60 text-center">
          Controls: {game.controlsHint} · Press <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono-num text-[10px] text-white">P</kbd> to resume
        </p>
      </div>
    </div>
  );
}

interface GameSessionHudBarProps {
  theme: GameThemeMeta;
  elapsedSec: number;
  bestScore: number;
  lastScore: number | null;
  newBest: boolean;
  controlsHint: string;
  isPaused: boolean;
  onRestart: () => void;
}

export function GameSessionHudBar({
  theme,
  elapsedSec,
  bestScore,
  lastScore,
  newBest,
  controlsHint,
  isPaused,
  onRestart,
}: GameSessionHudBarProps) {
  const milestone = Math.max(100, Math.ceil((Math.max(bestScore, lastScore || 0) + 1) / 100) * 100);
  const progressPct =
    lastScore !== null
      ? Math.min(100, Math.round((lastScore / milestone) * 100))
      : bestScore > 0
      ? Math.min(100, Math.round((bestScore / milestone) * 100))
      : 0;

  return (
    <div
      className="rounded-xl border border-white/12 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-white gb-game-fade-in"
      style={{ backgroundColor: `${theme.barBg}cc` }}
    >
      <div className="flex flex-wrap items-center gap-3 sm:gap-5">
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-white/65" />
          <span className="text-[10px] uppercase tracking-wider text-white/60">Time</span>
          <span className="font-mono-num text-xs sm:text-sm font-bold">
            {formatSessionTimer(elapsedSec)}
          </span>
          {isPaused ? (
            <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold uppercase">
              Paused
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-amber-300" />
          <span className="text-[10px] uppercase tracking-wider text-white/60">Best</span>
          <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-300">
            {bestScore.toLocaleString()}
          </span>
        </div>

        {lastScore !== null ? (
          <div className="flex items-center gap-1.5">
            {newBest ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wide gb-game-pop">
                <Sparkles className="w-3 h-3" />
                New Best: {lastScore.toLocaleString()}
              </span>
            ) : (
              <span className="text-[11px] font-mono-num text-white/85">
                Last: <strong className="text-white">{lastScore.toLocaleString()}</strong>
              </span>
            )}
          </div>
        ) : null}
      </div>

      {/* Progress to next milestone + quick restart */}
      <div className="flex items-center gap-3 ml-auto">
        <div className="hidden md:flex items-center gap-2">
          <span className="text-[10px] uppercase tracking-wider text-white/60 whitespace-nowrap">
            Target {milestone.toLocaleString()}
          </span>
          <div className="w-24 h-2 rounded-full bg-white/12 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%`, backgroundColor: theme.accent }}
            />
          </div>
        </div>
        <span className="hidden xl:inline text-[11px] text-white/60 truncate max-w-[200px]">
          {controlsHint}
        </span>
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold transition-colors cursor-pointer"
          title="Restart current game"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Restart</span>
        </button>
      </div>
    </div>
  );
}
