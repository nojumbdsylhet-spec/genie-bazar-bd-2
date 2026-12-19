import {
  ArrowLeft,
  CheckCircle2,
  Gamepad2,
  KeyRound,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  playClickFx,
  playPauseFx,
  playResumeFx,
  playStartFx,
} from '../../lib/gameAudio.ts';
import {
  GAMING_ZONE_GAMES,
  type GameMeta,
  type PublicAnalyticsSummary,
} from '../../types.ts';
import { GAME_COVER_ART, GAME_THEMES, type GameThemeMeta } from './gameArtworkMap.ts';
import {
  GameLoadingOverlay,
  GamePauseOverlay,
  GameSessionHudBar,
} from './GamePlatformOverlays.tsx';
import { GameShareBar } from './GameShareBar.tsx';
import { MobileTouchControls, hasMobileTouchControls } from './MobileTouchControls.tsx';
import {
  FruitSliceGame,
} from './games/ActionArcadeSuite.tsx';
import { BasketballShot3DGame } from './games/BasketballShot3DGame.tsx';
import { CarRacing3DGame } from './games/CarRacing3DGame.tsx';
import { DinoSurvivor3DGame } from './games/DinoSurvivor3DGame.tsx';
import { FlyingBird3DGame } from './games/FlyingBird3DGame.tsx';
import { PaperIo3DGame } from './games/PaperIo3DGame.tsx';
import { SharkEvolution3DGame } from './games/SharkEvolution3DGame.tsx';
import { SnakeIo3DGame } from './games/SnakeIo3DGame.tsx';
import { TempleRunner3DGame } from './games/TempleRunner3DGame.tsx';
import { Stage360Shell } from './three/Stage360Shell.tsx';
import { ArrowPuzzleGame } from './games/ArrowPuzzleGame.tsx';
import { CookingFeverGame } from './games/CookingFeverGame.tsx';
import { LudoKingGame } from './games/LudoKingGame.tsx';
import { PerfectLandingGame } from './games/PerfectLandingGame.tsx';
import {
  CandyMatchGame,
  Game2048,
  MemoryCardGame,
  MinesweeperGame,
  TetrisClassicGame,
  WaterSortGame,
  WoodBlockPuzzleGame,
  WordGuessGame,
} from './games/PuzzleLogicSuite.tsx';
import { RealBusDrivingGame } from './games/RealBusDrivingGame.tsx';
import {
  BrickBreakerGame,
  BubbleShooterGame,
  ChessAiGame,
  GoldMinerGame,
  PianoBeatTilesGame,
  TicTacToeGame,
} from './games/SkillBoardSuite.tsx';
import { VlinderDressUpGame } from './games/VlinderDressUpGame.tsx';
import { WordSearchGame } from './games/WordSearchGame.tsx';

const BEST_SCORES_KEY = 'geniebazar_game_bests_v1';
const GAMING_ACCESS_KEY = 'geniebazar_gaming_access_v1';

const GAME_3D_IDS = new Set([
  'real-bus-driving',
  'car-racing',
  'temple-run',
  'perfect-landing',
  'snake-io',
  'dino-survivor',
  'shark-evolution',
  'flying-bird',
  'basketball-shot',
  'paper-io',
]);

const UNLOCK_DURATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 days after Order ID unlock

interface LocalGamingAccess {
  unlockedOrderCode: string;
  unlockedAt: number | null;
  unlockExpiresAt: number | null;
  usedOrderCodes: string[];
}

const DEFAULT_ACCESS: LocalGamingAccess = {
  unlockedOrderCode: '',
  unlockedAt: null,
  unlockExpiresAt: null,
  usedOrderCodes: [],
};

function readLocalAccess(): LocalGamingAccess {
  try {
    const raw = window.localStorage.getItem(GAMING_ACCESS_KEY);
    if (!raw) return DEFAULT_ACCESS;
    const parsed = JSON.parse(raw) as Partial<LocalGamingAccess>;
    return {
      unlockedOrderCode:
        typeof parsed.unlockedOrderCode === 'string'
          ? parsed.unlockedOrderCode
          : '',
      unlockedAt:
        typeof parsed.unlockedAt === 'number' ? parsed.unlockedAt : null,
      unlockExpiresAt:
        typeof parsed.unlockExpiresAt === 'number'
          ? parsed.unlockExpiresAt
          : null,
      usedOrderCodes: Array.isArray(parsed.usedOrderCodes)
        ? parsed.usedOrderCodes.filter((c): c is string => typeof c === 'string')
        : [],
    };
  } catch {
    return DEFAULT_ACCESS;
  }
}

function saveLocalAccess(next: LocalGamingAccess): void {
  try {
    window.localStorage.setItem(GAMING_ACCESS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function formatRemainingDays(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalMinutes = Math.floor(clamped / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

interface GamingZoneViewProps {
  analyticsSummary: PublicAnalyticsSummary | null;
  initialGameId?: string | null;
  siteName?: string;
  gamingZoneLocked?: boolean;
  onActiveGameChange: (gameName: string) => void;
  onGameComplete: (
    gameId: string,
    score: number,
    durationSeconds: number,
    completed: boolean
  ) => void;
  onBackToStore: () => void;
}

const GENRE_ACCENTS: Record<string, string> = {
  Arcade: 'bg-emerald-500/15 text-emerald-800 border-emerald-500/25',
  Driving: 'bg-amber-400/20 text-amber-900 border-amber-500/30',
  Flight: 'bg-sky-500/15 text-sky-900 border-sky-500/25',
  Survival: 'bg-lime-500/20 text-lime-900 border-lime-600/25',
  Board: 'bg-rose-500/15 text-rose-900 border-rose-500/25',
  Puzzle: 'bg-violet-500/15 text-violet-900 border-violet-500/25',
  Word: 'bg-teal-500/15 text-teal-900 border-teal-500/25',
  Fashion: 'bg-pink-500/15 text-pink-900 border-pink-500/25',
  Runner: 'bg-orange-500/15 text-orange-900 border-orange-500/25',
  Music: 'bg-indigo-500/15 text-indigo-900 border-indigo-500/25',
  Sports: 'bg-cyan-500/15 text-cyan-900 border-cyan-500/25',
};

const DEFAULT_GAME_THEME: GameThemeMeta = {
  stageBg: '#0f172a',
  barBg: '#1e293b',
  accent: '#38bdf8',
  accentText: '#0f172a',
  rating: '4.7',
};

function GameArtwork({ gameId, gameName }: { gameId: string; gameName: string }) {
  const src = GAME_COVER_ART[gameId];
  const theme = GAME_THEMES[gameId] || DEFAULT_GAME_THEME;
  if (src) {
    return (
      <img
        src={src}
        alt={`${gameName} cover art`}
        loading="lazy"
        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
      />
    );
  }
  return (
    <div
      className="w-full h-full flex items-center justify-center text-white font-display font-bold text-sm px-3 text-center"
      style={{ backgroundColor: theme.stageBg }}
    >
      {gameName}
    </div>
  );
}

export function GamingZoneView({
  analyticsSummary,
  initialGameId,
  siteName,
  gamingZoneLocked = false,
  onActiveGameChange,
  onGameComplete,
  onBackToStore,
}: GamingZoneViewProps) {
  const [selectedGameId, setSelectedGameId] = useState<string | null>(() =>
    initialGameId && GAMING_ZONE_GAMES.some((g) => g.id === initialGameId)
      ? initialGameId
      : null
  );
  const [genreFilter, setGenreFilter] = useState<string>('All');
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(true);
  const stageRef = useRef<HTMLElement | null>(null);
  const [lastPlayedScore, setLastPlayedScore] = useState<number | null>(null);
  const [newBestAchieved, setNewBestAchieved] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restartSeed, setRestartSeed] = useState(0);
  const loadTimerRef = useRef<number | null>(null);
  const loadDoneRef = useRef<number | null>(null);
  const loadSafetyRef = useRef<number | null>(null);

  const clearLoadTimer = useCallback(() => {
    if (loadTimerRef.current !== null) {
      window.clearInterval(loadTimerRef.current);
      loadTimerRef.current = null;
    }
    if (loadDoneRef.current !== null) {
      window.clearTimeout(loadDoneRef.current);
      loadDoneRef.current = null;
    }
    if (loadSafetyRef.current !== null) {
      window.clearTimeout(loadSafetyRef.current);
      loadSafetyRef.current = null;
    }
  }, []);

  const triggerGameLoading = useCallback(() => {
    clearLoadTimer();
    setIsPaused(false);
    setElapsedSec(0);
    setLoadProgress(12);
    setIsLoading(true);
    let current = 12;
    loadTimerRef.current = window.setInterval(() => {
      current = Math.min(100, current + (current < 70 ? 22 : 18));
      setLoadProgress(current);
      if (current >= 100) {
        if (loadTimerRef.current !== null) {
          window.clearInterval(loadTimerRef.current);
          loadTimerRef.current = null;
        }
        loadDoneRef.current = window.setTimeout(() => {
          loadDoneRef.current = null;
          setIsLoading(false);
        }, 120);
      }
    }, 85);
    // Safety fallback so throttled mobile/background tabs can never stay stuck on loading
    loadSafetyRef.current = window.setTimeout(() => {
      clearLoadTimer();
      setLoadProgress(100);
      setIsLoading(false);
    }, 1200);
  }, [clearLoadTimer]);

  const skipGameLoading = useCallback(() => {
    clearLoadTimer();
    setLoadProgress(100);
    setIsLoading(false);
    playStartFx(muted);
  }, [clearLoadTimer, muted]);

  useEffect(() => {
    return () => clearLoadTimer();
  }, [clearLoadTimer]);

  const toggleFullscreen = useCallback(async () => {
    playClickFx(muted);
    const next = !isFullscreen;
    setIsFullscreen(next);
    try {
      if (next && stageRef.current?.requestFullscreen && !document.fullscreenElement) {
        await stageRef.current.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback CSS fixed fullscreen works reliably on iPhone Safari & iframes
    }
  }, [isFullscreen, muted]);

  const togglePause = useCallback(() => {
    if (!selectedGameId || isLoading) return;
    setIsPaused((prev) => {
      const next = !prev;
      if (next) {
        playPauseFx(muted);
      } else {
        playResumeFx(muted);
      }
      return next;
    });
  }, [selectedGameId, isLoading, muted]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        // Keep CSS fullscreen unless user explicitly exits or presses Escape
      }
    };
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        if (isFullscreen) {
          setIsFullscreen(false);
        } else if (selectedGameId && !isLoading) {
          togglePause();
        }
      } else if ((e.key === 'p' || e.key === 'P') && !isTyping && selectedGameId && !isLoading) {
        togglePause();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [isFullscreen, selectedGameId, isLoading, togglePause]);

  // Live session timer that pauses when loading or paused
  useEffect(() => {
    if (!selectedGameId || isLoading || isPaused) return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [selectedGameId, isLoading, isPaused]);

  const [access, setAccess] = useState<LocalGamingAccess>(() => readLocalAccess());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [orderInput, setOrderInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [unlockSuccess, setUnlockSuccess] = useState('');

  const [bestScores, setBestScores] = useState<Record<string, number>>(() => {
    try {
      const raw = window.localStorage.getItem(BEST_SCORES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, number>;
        return parsed && typeof parsed === 'object' ? parsed : {};
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });

  // Compute lock & remaining pass state driven by Admin gamingZoneLocked setting
  const isPassActive = Boolean(
    access.unlockedOrderCode &&
      access.unlockExpiresAt !== null &&
      nowMs < access.unlockExpiresAt
  );
  const passRemainingMs =
    isPassActive && access.unlockExpiresAt ? access.unlockExpiresAt - nowMs : 0;

  // When Admin sets Gaming Zone to Unlocked (gamingZoneLocked === false), everyone plays freely!
  // When Admin sets Gaming Zone to Locked (gamingZoneLocked === true), users MUST unlock with a valid Ordered Product / Order ID.
  const isLocked = Boolean(gamingZoneLocked && !isPassActive);

  // Archive expired order code into usedOrderCodes so an expired ID requires a new product order
  useEffect(() => {
    if (
      access.unlockedOrderCode &&
      access.unlockExpiresAt !== null &&
      nowMs >= access.unlockExpiresAt
    ) {
      setAccess((prev) => {
        if (!prev.unlockedOrderCode) return prev;
        const normalized = prev.unlockedOrderCode.toUpperCase();
        const used = prev.usedOrderCodes.includes(normalized)
          ? prev.usedOrderCodes
          : [...prev.usedOrderCodes, normalized];
        const updated: LocalGamingAccess = {
          ...prev,
          unlockedOrderCode: '',
          unlockedAt: null,
          unlockExpiresAt: null,
          usedOrderCodes: used,
        };
        saveLocalAccess(updated);
        return updated;
      });
    }
  }, [access.unlockedOrderCode, access.unlockExpiresAt, nowMs]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isLocked && selectedGameId) {
      setShowUnlockModal(true);
    }
  }, [isLocked, selectedGameId]);

  const genres = useMemo(
    () => [
      'All',
      '3D 360°',
      ...Array.from(new Set(GAMING_ZONE_GAMES.map((g) => g.genre))),
    ],
    []
  );

  const filteredGames = useMemo(
    () =>
      genreFilter === 'All'
        ? GAMING_ZONE_GAMES
        : genreFilter === '3D 360°'
        ? GAMING_ZONE_GAMES.filter((g) => GAME_3D_IDS.has(g.id))
        : GAMING_ZONE_GAMES.filter((g) => g.genre === genreFilter),
    [genreFilter]
  );

  const activeGame: GameMeta | null = useMemo(
    () => GAMING_ZONE_GAMES.find((g) => g.id === selectedGameId) || null,
    [selectedGameId]
  );

  const activeTheme: GameThemeMeta = useMemo(
    () => (activeGame ? GAME_THEMES[activeGame.id] || DEFAULT_GAME_THEME : DEFAULT_GAME_THEME),
    [activeGame]
  );

  useEffect(() => {
    onActiveGameChange(activeGame && !isLocked ? activeGame.name : '');
    return () => {
      onActiveGameChange('');
    };
  }, [activeGame, isLocked, onActiveGameChange]);

  useEffect(() => {
    if (initialGameId && GAMING_ZONE_GAMES.some((g) => g.id === initialGameId)) {
      setSelectedGameId(initialGameId);
    }
  }, [initialGameId]);

  const handleOpenGame = (gameId: string) => {
    if (isLocked) {
      setShowUnlockModal(true);
      return;
    }
    playStartFx(muted);
    setSelectedGameId(gameId);
    setLastPlayedScore(null);
    setNewBestAchieved(false);
    setRestartSeed((s) => s + 1);
    triggerGameLoading();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRestartGame = useCallback(() => {
    playStartFx(muted);
    setLastPlayedScore(null);
    setNewBestAchieved(false);
    setRestartSeed((s) => s + 1);
    triggerGameLoading();
  }, [muted, triggerGameLoading]);

  const handleExitToLobby = useCallback(() => {
    playClickFx(muted);
    clearLoadTimer();
    setIsLoading(false);
    setIsPaused(false);
    if (isFullscreen) setIsFullscreen(false);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setSelectedGameId(null);
  }, [clearLoadTimer, isFullscreen, muted]);

  const handleVerifyUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setUnlockError('');
    setUnlockSuccess('');

    const code = orderInput.trim().toUpperCase();
    if (code.length < 4) {
      setUnlockError('Enter the Ordered Product / Order ID (e.g. GB-261217-XXXX).');
      return;
    }

    if (access.usedOrderCodes.includes(code)) {
      setUnlockError(
        'This Order ID was already used and its 3-day pass has expired. Please order a new product in the shop to get a new Order ID.'
      );
      return;
    }

    setVerifying(true);
    try {
      const res = await fetch('/api/gaming/verify-unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_code: code }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setUnlockError(
          data.error ||
            'Invalid Order ID. Order any product from the shop to receive an Order ID.'
        );
        return;
      }

      const now = Date.now();
      const verifiedCode = String(data.order_code || code).toUpperCase();
      const updated: LocalGamingAccess = {
        ...access,
        unlockedOrderCode: verifiedCode,
        unlockedAt: now,
        unlockExpiresAt: now + UNLOCK_DURATION_MS,
      };
      saveLocalAccess(updated);
      setAccess(updated);
      setNowMs(now);
      setOrderInput('');
      setUnlockSuccess(
        `Unlocked locally with ${verifiedCode} for 3 days!`
      );
      window.setTimeout(() => {
        setShowUnlockModal(false);
        setUnlockSuccess('');
      }, 1100);
    } catch {
      setUnlockError('Network error while verifying Order ID. Please retry.');
    } finally {
      setVerifying(false);
    }
  };

  const handleGameStart = useCallback(
    (game: GameMeta) => {
      if (!isLocked) {
        onActiveGameChange(game.name);
      }
    },
    [isLocked, onActiveGameChange]
  );

  const handleGameFinish = useCallback(
    (gameId: string, score: number, durationSeconds: number, completed: boolean) => {
      setLastPlayedScore(score);
      setBestScores((prev) => {
        const previousBest = prev[gameId] || 0;
        const beatBest = score > previousBest && score > 0;
        setNewBestAchieved(beatBest);
        const nextBest = Math.max(previousBest, score);
        const updated = { ...prev, [gameId]: nextBest };
        try {
          window.localStorage.setItem(BEST_SCORES_KEY, JSON.stringify(updated));
        } catch {
          // ignore storage errors
        }
        return updated;
      });
      onGameComplete(gameId, score, durationSeconds, completed);
    },
    [onGameComplete]
  );

  const totalLocalBest = Object.values(bestScores).reduce(
    (sum, n) => sum + (Number(n) || 0),
    0
  );

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6 sm:space-y-8">
      {/* Vibrant Gradient Gaming Zone Hero */}
      <section className="rounded-2xl bg-gradient-to-br from-[#003B24] via-[#045232] to-[#007036] text-white p-5 sm:p-8 border border-[#008A2E]/50 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFD43B]/15 border border-[#FFD43B]/35 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#FFD43B]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>GENIE BAZAR Arcade · Exclusive In-Site Games</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Gamepad2 className="w-7 h-7 text-[#FFD43B] shrink-0" aria-hidden="true" />
              <span>GENIE BAZAR Gaming Zone</span>
            </h1>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              {gamingZoneLocked
                ? `Gaming Zone is currently locked by Admin. Order any product from GENIE BAZAR and enter your Order ID to unlock all ${GAMING_ZONE_GAMES.length} games locally for 3 days!`
                : `All ${GAMING_ZONE_GAMES.length} in-site arcade, runner, board, puzzle, sports & music games are unlocked and free to play with Mobile Full Screen controls!`}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 shrink-0">
            <div className="rounded-xl bg-white/12 backdrop-blur-sm border border-white/15 px-3 py-2.5 sm:px-4 sm:py-3">
              <span className="text-[10px] sm:text-[11px] text-white/75 block">
                {!gamingZoneLocked
                  ? 'Zone Status'
                  : isPassActive
                  ? 'Unlocked (Local)'
                  : 'Order ID Lock'}
              </span>
              <span
                className={`font-mono-num text-sm sm:text-base font-bold mt-0.5 block ${
                  !gamingZoneLocked || isPassActive ? 'text-[#4ADE80]' : 'text-rose-300'
                }`}
              >
                {!gamingZoneLocked
                  ? 'Unlocked'
                  : isPassActive
                  ? formatRemainingDays(passRemainingMs)
                  : 'Locked'}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 backdrop-blur-sm border border-white/15 px-3 py-2.5 sm:px-4 sm:py-3">
              <span className="text-[10px] sm:text-[11px] text-white/75 block">Online Now</span>
              <span className="font-mono-num text-base sm:text-xl font-bold text-[#FFD43B]">
                {analyticsSummary?.online_visitors ?? 1}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 backdrop-blur-sm border border-white/15 px-3 py-2.5 sm:px-4 sm:py-3">
              <span className="text-[10px] sm:text-[11px] text-white/75 block">Total Plays</span>
              <span className="font-mono-num text-base sm:text-xl font-bold text-white">
                {analyticsSummary?.total_game_plays ?? 0}
              </span>
            </div>
            <div className="rounded-xl bg-white/12 backdrop-blur-sm border border-white/15 px-3 py-2.5 sm:px-4 sm:py-3">
              <span className="text-[10px] sm:text-[11px] text-white/75 block">Best Sum</span>
              <span className="font-mono-num text-base sm:text-xl font-bold text-[#4ADE80]">
                {totalLocalBest}
              </span>
            </div>
          </div>
        </div>

        {/* Local Access Status Strip */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            {!gamingZoneLocked ? (
              <>
                <Unlock className="w-4 h-4 text-[#4ADE80] shrink-0" />
                <span>
                  All <strong>{GAMING_ZONE_GAMES.length} Games Unlocked</strong> · Free Access Open Now!
                </span>
              </>
            ) : isPassActive ? (
              <>
                <Unlock className="w-4 h-4 text-[#4ADE80] shrink-0" />
                <span>
                  Local Pass Active · Order ID:{' '}
                  <strong className="font-mono-num text-[#FFD43B]">
                    {access.unlockedOrderCode}
                  </strong>{' '}
                  ({formatRemainingDays(passRemainingMs)})
                </span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4 text-rose-300 shrink-0" />
                <span className="text-rose-200 font-medium">
                  Locked · Order a product in the shop &amp; enter your Order ID to unlock for 3 days.
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setUnlockError('');
              setUnlockSuccess('');
              setShowUnlockModal((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFD43B] text-[#003B24] text-xs font-bold hover:bg-white transition-colors shadow-sm cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>
              {isPassActive
                ? 'Local Pass Info'
                : gamingZoneLocked
                ? 'Unlock with Order ID'
                : 'Save Order ID'}
            </span>
          </button>
        </div>
      </section>

      {/* Inline Unlock / Lock Banner Panel */}
      {(showUnlockModal || isLocked) ? (
        <section className="bg-gradient-to-br from-white to-[#EAF7E8]/60 border-2 border-[#008A2E]/35 rounded-2xl p-5 sm:p-7 space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isPassActive
                    ? 'bg-[#008A2E] text-white'
                    : 'bg-[#FFD43B] text-[#003B24]'
                }`}
              >
                {isPassActive ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <Lock className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#003B24]">
                  {isPassActive
                    ? '3-Day Local Gaming Pass Active'
                    : isLocked
                    ? 'Gaming Zone Locked — Enter Ordered Product / Order ID'
                    : 'Unlock 3 Extra Days with Ordered Product / Order ID'}
                </h2>
                <p className="text-xs sm:text-sm text-[#003B24]/80 mt-0.5 leading-relaxed">
                  {isPassActive
                    ? `Unlocked locally on this browser using Order ID ${access.unlockedOrderCode} (${formatRemainingDays(passRemainingMs)}).`
                    : 'Order any product from GENIE BAZAR to receive your unique Order ID (e.g. GB-261217-XXXX), then enter it below to unlock all games locally for 3 days. When 3 days end, place a new product order for a fresh ID.'}
                </p>
              </div>
            </div>

            {!isLocked && showUnlockModal ? (
              <button
                type="button"
                onClick={() => setShowUnlockModal(false)}
                className="px-3 py-1.5 rounded-lg border border-[#003B24]/15 bg-white text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer self-start"
              >
                Close
              </button>
            ) : null}
          </div>

          <form
            onSubmit={handleVerifyUnlock}
            className="flex flex-col sm:flex-row gap-3 pt-1"
          >
            <input
              type="text"
              value={orderInput}
              onChange={(e) => setOrderInput(e.target.value)}
              placeholder="Enter Ordered Product / Order ID (e.g. GB-261217-XXXX)"
              className="flex-1 h-11 px-4 rounded-xl bg-white border border-[#003B24]/25 text-sm font-mono-num uppercase placeholder:normal-case focus:border-[#008A2E] focus:outline-none"
            />
            <button
              type="submit"
              disabled={verifying}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] disabled:opacity-60 cursor-pointer shrink-0"
            >
              {verifying ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Unlock className="w-4 h-4" />
              )}
              <span>{verifying ? 'Verifying...' : 'Unlock 3 Days'}</span>
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#FFD43B] text-[#003B24] text-sm font-bold hover:bg-[#ffe066] cursor-pointer shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Order Product</span>
            </button>
          </form>

          {unlockError ? (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {unlockError}
            </p>
          ) : null}
          {unlockSuccess ? (
            <p className="text-xs font-medium text-[#008A2E] bg-[#EAF7E8] border border-[#008A2E]/25 rounded-lg px-3.5 py-2.5">
              {unlockSuccess}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Active Game Stage — Authentic Per-Game Theme */}
      {activeGame && !isLocked ? (
        <section
          ref={stageRef}
          style={{ backgroundColor: activeTheme.stageBg }}
          className={
            isFullscreen
              ? 'fixed inset-0 z-[100] flex flex-col overflow-hidden text-white'
              : 'relative rounded-2xl overflow-hidden shadow-2xl border border-white/15 text-white gb-game-fade-in'
          }
        >
          <div
            style={{ backgroundColor: activeTheme.barBg }}
            className={
              isFullscreen
                ? 'flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/15 shrink-0'
                : 'flex flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-3.5 border-b border-white/15'
            }
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={handleExitToLobby}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer shrink-0 bg-white/12 text-white hover:bg-white/22 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>{isFullscreen ? 'Exit' : 'All Games'}</span>
              </button>
              {GAME_COVER_ART[activeGame.id] ? (
                <img
                  src={GAME_COVER_ART[activeGame.id]}
                  alt={activeGame.name}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover border border-white/25 shadow shrink-0"
                />
              ) : null}
              <div className="min-w-0">
                <h2
                  className={`font-display font-bold truncate ${
                    isFullscreen ? 'text-sm sm:text-base' : 'text-lg sm:text-xl'
                  }`}
                  style={{ color: activeTheme.accent }}
                >
                  {activeGame.name}
                </h2>
                {!isFullscreen ? (
                  <p className="text-xs text-white/75 flex items-center gap-2">
                    <span>{activeGame.genre}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-0.5 text-amber-300 font-semibold">
                      <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                      {activeTheme.rating}
                    </span>
                    <span className="hidden md:inline">· Controls: {activeGame.controlsHint}</span>
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {gamingZoneLocked && isPassActive && !isFullscreen ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/12 text-white font-mono-num text-xs font-bold">
                  <Unlock className="w-3.5 h-3.5" style={{ color: activeTheme.accent }} />
                  <span>{formatRemainingDays(passRemainingMs)}</span>
                </span>
              ) : null}
              {hasMobileTouchControls(activeGame.id) ? (
                <button
                  type="button"
                  onClick={() => setShowTouchPad((v) => !v)}
                  style={
                    showTouchPad
                      ? {
                          backgroundColor: activeTheme.accent,
                          color: activeTheme.accentText,
                          borderColor: activeTheme.accent,
                        }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                    showTouchPad
                      ? ''
                      : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
                  }`}
                  title="Toggle On-Screen Mobile Buttons"
                >
                  <Gamepad2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Buttons</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/25 bg-white/10 text-white text-xs font-semibold hover:bg-white/20 active:scale-95 transition-all cursor-pointer"
                aria-label="Pause game"
                title="Pause Game (P)"
              >
                <Pause className="w-4 h-4" />
                <span className="hidden sm:inline">Pause</span>
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                style={{ backgroundColor: activeTheme.accent, color: activeTheme.accentText }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-sm"
                aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                <span>{isFullscreen ? 'Exit Full' : 'Full Screen'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickFx(muted);
                  setMuted((m) => !m);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/25 bg-white/8 text-white text-xs font-semibold hover:bg-white/18 active:scale-95 transition-all cursor-pointer"
                aria-label={muted ? 'Unmute game sound effects' : 'Mute game sound effects'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span className="hidden sm:inline">{muted ? 'Sound Off' : 'Sound On'}</span>
              </button>
              {!isFullscreen ? (
                <button
                  type="button"
                  onClick={onBackToStore}
                  className="px-3 py-2 rounded-lg border border-white/25 bg-white/8 text-xs font-semibold text-white hover:bg-white/18 transition-colors cursor-pointer"
                >
                  Back to Shop
                </button>
              ) : null}
            </div>
          </div>

          {/* Quick Game Switcher (normal mode only) */}
          {!isFullscreen ? (
            <div
              style={{ backgroundColor: activeTheme.barBg }}
              className="flex items-center gap-2 overflow-x-auto px-4 sm:px-6 py-2.5 border-b border-white/10"
            >
              {GAMING_ZONE_GAMES.map((g) => {
                const isCurr = g.id === activeGame.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleOpenGame(g.id)}
                    style={
                      isCurr
                        ? { backgroundColor: activeTheme.accent, color: activeTheme.accentText }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isCurr ? 'shadow-sm' : 'bg-white/10 text-white/85 hover:bg-white/20'
                    }`}
                  >
                    {GAME_COVER_ART[g.id] ? (
                      <img
                        src={GAME_COVER_ART[g.id]}
                        alt=""
                        className="w-5 h-5 rounded object-cover"
                      />
                    ) : null}
                    <span>{g.name}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className={isFullscreen ? 'relative flex-1 flex flex-col min-h-0 overflow-hidden' : 'relative p-3.5 sm:p-6 space-y-4'}>
          {/* Loading Screen Overlay (kept inside stage body so top controls stay accessible) */}
          {isLoading ? (
            <GameLoadingOverlay
              game={activeGame}
              theme={activeTheme}
              logoSrc={GAME_COVER_ART[activeGame.id]}
              progress={loadProgress}
              onSkip={skipGameLoading}
            />
          ) : null}

          {/* Pause Menu Overlay */}
          {isPaused && !isLoading ? (
            <GamePauseOverlay
              game={activeGame}
              theme={activeTheme}
              logoSrc={GAME_COVER_ART[activeGame.id]}
              elapsedSec={elapsedSec}
              bestScore={bestScores[activeGame.id] || 0}
              muted={muted}
              isFullscreen={isFullscreen}
              onResume={togglePause}
              onRestart={handleRestartGame}
              onToggleMute={() => {
                playClickFx(muted);
                setMuted((m) => !m);
              }}
              onToggleFullscreen={toggleFullscreen}
              onExit={handleExitToLobby}
            />
          ) : null}

          {/* Live Session HUD Bar (Timer, Best, Progress Target, Restart) */}
          {!isFullscreen ? (
            <GameSessionHudBar
              theme={activeTheme}
              elapsedSec={elapsedSec}
              bestScore={bestScores[activeGame.id] || 0}
              lastScore={lastPlayedScore}
              newBest={newBestAchieved}
              controlsHint={activeGame.controlsHint}
              isPaused={isPaused}
              onRestart={handleRestartGame}
            />
          ) : null}

          {/* Render Selected Game Component */}
          <div
            key={`${activeGame.id}-${restartSeed}`}
            className={`${
              isFullscreen
                ? 'flex-1 overflow-y-auto flex flex-col items-center justify-center px-2 py-2'
                : 'pt-1'
            } ${isPaused || isLoading ? 'pointer-events-none select-none' : ''}`}
          >
            {activeGame.id === 'snake-io' ? (
              <SnakeIo3DGame muted={muted} bestScore={bestScores['snake-io'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('snake-io', s, d, c)} />
            ) : null}
            {activeGame.id === 'real-bus-driving' ? (
              <RealBusDrivingGame muted={muted} bestScore={bestScores['real-bus-driving'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('real-bus-driving', s, d, c)} />
            ) : null}
            {activeGame.id === 'perfect-landing' ? (
              <PerfectLandingGame muted={muted} bestScore={bestScores['perfect-landing'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('perfect-landing', s, d, c)} />
            ) : null}
            {activeGame.id === 'dino-survivor' ? (
              <DinoSurvivor3DGame muted={muted} bestScore={bestScores['dino-survivor'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('dino-survivor', s, d, c)} />
            ) : null}
            {activeGame.id === 'paper-io' ? (
              <PaperIo3DGame muted={muted} bestScore={bestScores['paper-io'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('paper-io', s, d, c)} />
            ) : null}
            {activeGame.id === 'temple-run' ? (
              <TempleRunner3DGame muted={muted} bestScore={bestScores['temple-run'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('temple-run', s, d, c)} />
            ) : null}
            {activeGame.id === 'shark-evolution' ? (
              <SharkEvolution3DGame muted={muted} bestScore={bestScores['shark-evolution'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('shark-evolution', s, d, c)} />
            ) : null}
            {activeGame.id === 'car-racing' ? (
              <CarRacing3DGame muted={muted} bestScore={bestScores['car-racing'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('car-racing', s, d, c)} />
            ) : null}
            {activeGame.id === 'flying-bird' ? (
              <FlyingBird3DGame muted={muted} bestScore={bestScores['flying-bird'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('flying-bird', s, d, c)} />
            ) : null}
            {activeGame.id === 'basketball-shot' ? (
              <BasketballShot3DGame muted={muted} bestScore={bestScores['basketball-shot'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('basketball-shot', s, d, c)} />
            ) : null}

            {/* 20 Board, Puzzle, Word, Card & Arcade Games with Interactive 360° 3D Stage */}
            {!GAME_3D_IDS.has(activeGame.id) ? (
              <Stage360Shell
                accent={activeTheme.accent}
                accentText={activeTheme.accentText}
                title={activeGame.name}
              >
                {activeGame.id === 'ludo-king' ? (
                  <LudoKingGame muted={muted} bestScore={bestScores['ludo-king'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('ludo-king', s, d, c)} />
                ) : null}
                {activeGame.id === 'arrow-puzzle' ? (
                  <ArrowPuzzleGame muted={muted} bestScore={bestScores['arrow-puzzle'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('arrow-puzzle', s, d, c)} />
                ) : null}
                {activeGame.id === 'cooking-fever' ? (
                  <CookingFeverGame muted={muted} bestScore={bestScores['cooking-fever'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('cooking-fever', s, d, c)} />
                ) : null}
                {activeGame.id === 'word-search' ? (
                  <WordSearchGame muted={muted} bestScore={bestScores['word-search'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('word-search', s, d, c)} />
                ) : null}
                {activeGame.id === 'vlinder-dressup' ? (
                  <VlinderDressUpGame muted={muted} bestScore={bestScores['vlinder-dressup'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('vlinder-dressup', s, d, c)} />
                ) : null}
                {activeGame.id === 'fruit-slice' ? (
                  <FruitSliceGame muted={muted} bestScore={bestScores['fruit-slice'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('fruit-slice', s, d, c)} />
                ) : null}
                {activeGame.id === '2048-puzzle' ? (
                  <Game2048 muted={muted} bestScore={bestScores['2048-puzzle'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('2048-puzzle', s, d, c)} />
                ) : null}
                {activeGame.id === 'tetris-classic' ? (
                  <TetrisClassicGame muted={muted} bestScore={bestScores['tetris-classic'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('tetris-classic', s, d, c)} />
                ) : null}
                {activeGame.id === 'wood-block' ? (
                  <WoodBlockPuzzleGame muted={muted} bestScore={bestScores['wood-block'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('wood-block', s, d, c)} />
                ) : null}
                {activeGame.id === 'memory-card' ? (
                  <MemoryCardGame muted={muted} bestScore={bestScores['memory-card'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('memory-card', s, d, c)} />
                ) : null}
                {activeGame.id === 'water-sort' ? (
                  <WaterSortGame muted={muted} bestScore={bestScores['water-sort'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('water-sort', s, d, c)} />
                ) : null}
                {activeGame.id === 'minesweeper' ? (
                  <MinesweeperGame muted={muted} bestScore={bestScores['minesweeper'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('minesweeper', s, d, c)} />
                ) : null}
                {activeGame.id === 'candy-match' ? (
                  <CandyMatchGame muted={muted} bestScore={bestScores['candy-match'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('candy-match', s, d, c)} />
                ) : null}
                {activeGame.id === 'word-guess' ? (
                  <WordGuessGame muted={muted} bestScore={bestScores['word-guess'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('word-guess', s, d, c)} />
                ) : null}
                {activeGame.id === 'piano-tiles' ? (
                  <PianoBeatTilesGame muted={muted} bestScore={bestScores['piano-tiles'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('piano-tiles', s, d, c)} />
                ) : null}
                {activeGame.id === 'bubble-shooter' ? (
                  <BubbleShooterGame muted={muted} bestScore={bestScores['bubble-shooter'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('bubble-shooter', s, d, c)} />
                ) : null}
                {activeGame.id === 'brick-breaker' ? (
                  <BrickBreakerGame muted={muted} bestScore={bestScores['brick-breaker'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('brick-breaker', s, d, c)} />
                ) : null}
                {activeGame.id === 'gold-miner' ? (
                  <GoldMinerGame muted={muted} bestScore={bestScores['gold-miner'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('gold-miner', s, d, c)} />
                ) : null}
                {activeGame.id === 'tic-tac-toe' ? (
                  <TicTacToeGame muted={muted} bestScore={bestScores['tic-tac-toe'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('tic-tac-toe', s, d, c)} />
                ) : null}
                {activeGame.id === 'chess-ai' ? (
                  <ChessAiGame muted={muted} bestScore={bestScores['chess-ai'] || 0} locked={isLocked} onGameStart={() => handleGameStart(activeGame)} onGameEnd={(s, d, c) => handleGameFinish('chess-ai', s, d, c)} />
                ) : null}
              </Stage360Shell>
            ) : null}
          </div>

          {/* On-Screen Mobile Touch Gamepad */}
          {showTouchPad && hasMobileTouchControls(activeGame.id) ? (
            <div
              style={{ backgroundColor: activeTheme.barBg }}
              className={
                isFullscreen
                  ? 'shrink-0 border-t border-white/15 pb-[env(safe-area-inset-bottom)]'
                  : 'lg:hidden rounded-2xl border border-white/15 shadow-inner'
              }
            >
              <MobileTouchControls
                gameId={activeGame.id}
                accent={activeTheme.accent}
                accentText={activeTheme.accentText}
                muted={muted}
              />
            </div>
          ) : null}

          {/* Share Option Below Active Game (normal mode) */}
          {!isFullscreen ? (
            <div className="bg-white rounded-2xl p-1">
              <GameShareBar
                gameId={activeGame.id}
                gameName={activeGame.name}
                lastScore={lastPlayedScore}
                siteName={siteName}
              />
            </div>
          ) : null}
          </div>
        </section>
      ) : (
        /* Game Lobby Grid */
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {genres.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setGenreFilter(genre)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    genreFilter === genre
                      ? 'bg-[#008A2E] text-white shadow-sm'
                      : 'bg-[#EAF7E8] text-[#003B24] hover:bg-[#d5efd1]'
                  }`}
                >
                  {genre}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{muted ? 'Muted' : 'Audio FX On'}</span>
              </button>
              <button
                type="button"
                onClick={onBackToStore}
                className="px-3.5 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
              >
                Return to Storefront
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredGames.map((game) => {
              const best = bestScores[game.id] || 0;
              const gameTheme = GAME_THEMES[game.id] || DEFAULT_GAME_THEME;
              const badgeStyle =
                GENRE_ACCENTS[game.genre] ||
                'bg-[#EAF7E8] text-[#008A2E] border-[#008A2E]/20';
              return (
                <article
                  key={game.id}
                  className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-200 gb-game-fade-in"
                >
                  <div
                    className="relative aspect-[16/10] w-full overflow-hidden"
                    style={{ backgroundColor: gameTheme.stageBg }}
                  >
                    <GameArtwork gameId={game.id} gameName={game.name} />
                    <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />
                    <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-[11px] font-bold text-amber-300 border border-white/15">
                      <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                      {gameTheme.rating}
                    </span>
                    {GAME_3D_IDS.has(game.id) ? (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-sky-500 text-white text-[10px] font-extrabold uppercase tracking-wider shadow">
                        3D · 360°
                      </span>
                    ) : null}
                    <span
                      className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide shadow"
                      style={{ backgroundColor: gameTheme.accent, color: gameTheme.accentText }}
                    >
                      {game.genre}
                    </span>
                    {isLocked ? (
                      <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-bold shadow">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Locked</span>
                        </span>
                      </div>
                    ) : null}
                  </div>
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                          GAME_3D_IDS.has(game.id)
                            ? 'bg-sky-500/15 text-sky-900 border-sky-500/30'
                            : badgeStyle
                        }`}
                      >
                        {GAME_3D_IDS.has(game.id) ? 'Real 3D WebGL' : '360° 3D View'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num text-slate-700 font-semibold">
                        <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                        Best: {best}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-base text-slate-900 group-hover:text-blue-600 transition-colors">
                      {game.name}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed flex-1">
                      {game.description}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-3 pt-2.5 border-t border-slate-100">
                      {game.controlsHint}
                    </p>

                    <button
                      type="button"
                      onClick={() => handleOpenGame(game.id)}
                      style={
                        isLocked
                          ? undefined
                          : { backgroundColor: gameTheme.stageBg, color: '#ffffff' }
                      }
                      className={`mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm hover:brightness-125 ${
                        isLocked
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : ''
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Unlock with Order ID</span>
                        </>
                      ) : (
                        <>
                          <Gamepad2 className="w-3.5 h-3.5" style={{ color: gameTheme.accent }} />
                          <span>Play Now</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Share Gaming Zone Option */}
          <GameShareBar siteName={siteName} />
        </section>
      )}
    </main>
  );
}
