import {
  ArrowLeft,
  CheckCircle2,
  Gamepad2,
  KeyRound,
  Loader2,
  Lock,
  ShoppingBag,
  Sparkles,
  Trophy,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  GAMING_ZONE_GAMES,
  type GameMeta,
  type PublicAnalyticsSummary,
} from '../../types.ts';
import { GameShareBar } from './GameShareBar.tsx';
import { ArrowPuzzleGame } from './games/ArrowPuzzleGame.tsx';
import { CookingFeverGame } from './games/CookingFeverGame.tsx';
import { DinoSurvivorGame } from './games/DinoSurvivorGame.tsx';
import { LudoKingGame } from './games/LudoKingGame.tsx';
import { PerfectLandingGame } from './games/PerfectLandingGame.tsx';
import { RealBusDrivingGame } from './games/RealBusDrivingGame.tsx';
import { SnakeIoGame } from './games/SnakeIoGame.tsx';
import { VlinderDressUpGame } from './games/VlinderDressUpGame.tsx';
import { WordSearchGame } from './games/WordSearchGame.tsx';

const BEST_SCORES_KEY = 'geniebazar_game_bests_v1';
const GAMING_ACCESS_KEY = 'geniebazar_gaming_access_v1';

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
};

function GameArtwork({ gameId }: { gameId: string }) {
  switch (gameId) {
    case 'snake-io':
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="snakeBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#032619" />
              <stop offset="100%" stopColor="#074B30" />
            </linearGradient>
          </defs>
          <rect width="160" height="90" fill="url(#snakeBg)" />
          <circle cx="32" cy="24" r="4" fill="#38BDF8" />
          <circle cx="132" cy="64" r="4.5" fill="#FB7185" />
          <circle cx="118" cy="22" r="4" fill="#FFD43B" />
          <circle cx="52" cy="70" r="3" fill="#4ADE80" />
          <path
            d="M22 58 Q 52 26, 78 52 T 124 42"
            fill="none"
            stroke="#10B981"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <circle cx="124" cy="42" r="8" fill="#FFD43B" />
          <circle cx="127" cy="39.5" r="2" fill="#003B24" />
        </svg>
      );
    case 'real-bus-driving':
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="busRoadBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0B4628" />
              <stop offset="100%" stopColor="#14633B" />
            </linearGradient>
          </defs>
          <rect width="160" height="90" fill="url(#busRoadBg)" />
          <rect x="34" y="0" width="92" height="90" fill="#1E293B" />
          <rect x="38" y="0" width="2.5" height="90" fill="#FFD43B" />
          <rect x="119.5" y="0" width="2.5" height="90" fill="#FFD43B" />
          <line x1="80" y1="4" x2="80" y2="86" stroke="#FFFFFF" strokeOpacity="0.45" strokeDasharray="8 7" strokeWidth="2.5" />
          <rect x="104" y="10" width="20" height="32" rx="3" fill="#FFD43B" fillOpacity="0.28" stroke="#FFD43B" strokeWidth="1.5" />
          <rect x="52" y="22" width="24" height="48" rx="6" fill="#10B981" stroke="#FFD43B" strokeWidth="2" />
          <rect x="55" y="26" width="18" height="10" rx="2.5" fill="#0F172A" />
          <rect x="76" y="34" width="6" height="24" rx="2" fill="#FFD43B" />
          <rect x="92" y="54" width="16" height="26" rx="4" fill="#38BDF8" />
          <rect x="95" y="58" width="10" height="6" rx="1.5" fill="#0F172A" />
        </svg>
      );
    case 'perfect-landing':
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="skyBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#072D3B" />
              <stop offset="100%" stopColor="#0E5A42" />
            </linearGradient>
          </defs>
          <rect width="160" height="90" fill="url(#skyBg)" />
          <circle cx="128" cy="24" r="14" fill="#FFD43B" fillOpacity="0.22" />
          <rect x="0" y="70" width="160" height="20" fill="#06311D" />
          <rect x="64" y="67" width="84" height="7" rx="1.5" fill="#334155" />
          <rect x="86" y="66" width="24" height="3.5" fill="#4ADE80" />
          <g transform="translate(52 38) rotate(11)">
            <ellipse cx="0" cy="0" rx="21" ry="6.5" fill="#FFFFFF" />
            <polygon points="-18,-2 -25,-12 -10,-4" fill="#10B981" />
            <rect x="-5" y="1.5" width="13" height="3.5" rx="1" fill="#FFD43B" />
          </g>
        </svg>
      );
    case 'ludo-king':
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="90" fill="#064E3B" />
          <rect x="44" y="9" width="72" height="72" rx="6" fill="#FFFFFF" stroke="#FFD43B" strokeWidth="2.5" />
          <rect x="48" y="13" width="26" height="26" rx="3" fill="#E11D48" />
          <rect x="86" y="13" width="26" height="26" rx="3" fill="#F59E0B" />
          <rect x="48" y="51" width="26" height="26" rx="3" fill="#008A2E" />
          <rect x="86" y="51" width="26" height="26" rx="3" fill="#0284C7" />
          <polygon points="74,39 86,39 80,45" fill="#F59E0B" />
          <polygon points="74,51 86,51 80,45" fill="#008A2E" />
          <polygon points="74,39 74,51 80,45" fill="#E11D48" />
          <polygon points="86,39 86,51 80,45" fill="#0284C7" />
          <circle cx="61" cy="26" r="5" fill="#FFFFFF" />
          <circle cx="99" cy="64" r="5" fill="#FFFFFF" />
        </svg>
      );
    case 'arrow-puzzle':
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="90" fill="#F0FDF4" />
          <rect x="34" y="14" width="26" height="26" rx="6" fill="#008A2E" />
          <rect x="67" y="14" width="26" height="26" rx="6" fill="#F59E0B" />
          <rect x="100" y="14" width="26" height="26" rx="6" fill="#0284C7" />
          <rect x="34" y="47" width="26" height="26" rx="6" fill="#E11D48" />
          <rect x="67" y="47" width="26" height="26" rx="6" fill="#7C3AED" />
          <rect x="100" y="47" width="26" height="26" rx="6" fill="#10B981" />
          <path d="M41 27 H53 M49 22 L54 27 L49 32" stroke="#FFFFFF" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M80 33 V21 M75 25 L80 20 L85 25" stroke="#FFFFFF" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M119 60 H107 M111 55 L106 60 L111 65" stroke="#FFFFFF" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'cooking-fever':
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="cookBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7C2D12" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <rect width="160" height="90" fill="url(#cookBg)" />
          <rect x="16" y="54" width="128" height="26" rx="6" fill="#FEF3C7" />
          <ellipse cx="52" cy="48" rx="18" ry="6" fill="#F59E0B" />
          <rect x="36" y="40" width="32" height="7" rx="3" fill="#78350F" />
          <path d="M34 40 Q52 24 70 40 Z" fill="#FBBF24" />
          <rect x="96" y="28" width="20" height="26" rx="3" fill="#EF4444" />
          <rect x="98" y="18" width="4" height="12" fill="#FDE047" />
          <rect x="104" y="15" width="4" height="15" fill="#FDE047" />
          <rect x="110" y="19" width="4" height="11" fill="#FDE047" />
        </svg>
      );
    case 'word-search':
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="90" fill="#042F2E" />
          <rect x="24" y="14" width="112" height="62" rx="8" fill="#FFFFFF" />
          <rect x="32" y="24" width="70" height="16" rx="8" fill="#10B981" />
          <rect x="54" y="48" width="66" height="16" rx="8" fill="#FFD43B" />
          <text x="41" y="36" fill="#FFFFFF" fontSize="11" fontWeight="bold" fontFamily="sans-serif">
            G E N I E
          </text>
          <text x="63" y="60" fill="#003B24" fontSize="11" fontWeight="bold" fontFamily="sans-serif">
            B A Z A R
          </text>
        </svg>
      );
    case 'vlinder-dressup':
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="dollBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#831843" />
              <stop offset="100%" stopColor="#6D28D9" />
            </linearGradient>
          </defs>
          <rect width="160" height="90" fill="url(#dollBg)" />
          <ellipse cx="62" cy="52" rx="18" ry="12" transform="rotate(-20 62 52)" fill="#FBCFE8" />
          <ellipse cx="98" cy="52" rx="18" ry="12" transform="rotate(20 98 52)" fill="#FBCFE8" />
          <path d="M68 50 L92 50 L102 82 L58 82 Z" fill="#10B981" stroke="#FFD43B" strokeWidth="2" />
          <circle cx="80" cy="34" r="15" fill="#FDE68A" />
          <path d="M65 33 Q80 14 95 33 Z" fill="#1E293B" />
          <polygon points="71,20 75,11 80,17 85,11 89,20" fill="#FFD43B" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 160 90" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id="dinoBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#072418" />
              <stop offset="100%" stopColor="#12472D" />
            </linearGradient>
          </defs>
          <rect width="160" height="90" fill="url(#dinoBg)" />
          <circle cx="80" cy="45" r="10" fill="#FFFFFF" stroke="#FFD43B" strokeWidth="3" />
          <circle cx="36" cy="28" r="9" fill="#84CC16" />
          <circle cx="124" cy="28" r="12" fill="#EF4444" />
          <circle cx="118" cy="66" r="9" fill="#F97316" />
          <polygon points="44,62 50,68 44,74 38,68" fill="#4ADE80" />
          <circle cx="96" cy="39" r="3" fill="#FFD43B" />
        </svg>
      );
  }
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
  const [lastPlayedScore, setLastPlayedScore] = useState<number | null>(null);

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
    () => ['All', ...Array.from(new Set(GAMING_ZONE_GAMES.map((g) => g.genre)))],
    []
  );

  const filteredGames = useMemo(
    () =>
      genreFilter === 'All'
        ? GAMING_ZONE_GAMES
        : GAMING_ZONE_GAMES.filter((g) => g.genre === genreFilter),
    [genreFilter]
  );

  const activeGame: GameMeta | null = useMemo(
    () => GAMING_ZONE_GAMES.find((g) => g.id === selectedGameId) || null,
    [selectedGameId]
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
    setSelectedGameId(gameId);
    setLastPlayedScore(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
        const nextBest = Math.max(prev[gameId] || 0, score);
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
                ? 'Gaming Zone is currently locked by Admin. Order any product from GENIE BAZAR and enter your Order ID to unlock all 9 games locally for 3 days!'
                : 'All 9 in-site arcade, board, puzzle & dress-up games are unlocked and free to play directly inside GENIE BAZAR!'}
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

      {/* Active Game Stage */}
      {activeGame && !isLocked ? (
        <section className="bg-white border border-[#003B24]/15 rounded-2xl p-3.5 sm:p-7 space-y-5 sm:space-y-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#003B24]/10 pb-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedGameId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>All Games</span>
              </button>
              <div>
                <h2 className="font-display text-xl font-bold text-[#003B24]">
                  {activeGame.name}
                </h2>
                <p className="text-xs text-[#003B24]/65">
                  {activeGame.genre} · Controls: {activeGame.controlsHint}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {gamingZoneLocked && isPassActive ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EAF7E8] text-[#008A2E] font-mono-num text-xs font-bold">
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{formatRemainingDays(passRemainingMs)}</span>
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
                aria-label={muted ? 'Unmute game sound effects' : 'Mute game sound effects'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{muted ? 'Sound Off' : 'Sound On'}</span>
              </button>
              <button
                type="button"
                onClick={onBackToStore}
                className="px-3 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
              >
                Back to Shop
              </button>
            </div>
          </div>

          {/* Quick Game Switcher */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {GAMING_ZONE_GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => handleOpenGame(g.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  g.id === activeGame.id
                    ? 'bg-[#008A2E] text-white shadow-sm'
                    : 'bg-[#EAF7E8]/80 text-[#003B24] hover:bg-[#EAF7E8]'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>

          {/* Render Selected Game Component */}
          <div className="pt-1">
            {activeGame.id === 'snake-io' ? (
              <SnakeIoGame
                muted={muted}
                bestScore={bestScores['snake-io'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('snake-io', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'real-bus-driving' ? (
              <RealBusDrivingGame
                muted={muted}
                bestScore={bestScores['real-bus-driving'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('real-bus-driving', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'perfect-landing' ? (
              <PerfectLandingGame
                muted={muted}
                bestScore={bestScores['perfect-landing'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('perfect-landing', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'dino-survivor' ? (
              <DinoSurvivorGame
                muted={muted}
                bestScore={bestScores['dino-survivor'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('dino-survivor', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'ludo-king' ? (
              <LudoKingGame
                muted={muted}
                bestScore={bestScores['ludo-king'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('ludo-king', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'arrow-puzzle' ? (
              <ArrowPuzzleGame
                muted={muted}
                bestScore={bestScores['arrow-puzzle'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('arrow-puzzle', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'cooking-fever' ? (
              <CookingFeverGame
                muted={muted}
                bestScore={bestScores['cooking-fever'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('cooking-fever', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'word-search' ? (
              <WordSearchGame
                muted={muted}
                bestScore={bestScores['word-search'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('word-search', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'vlinder-dressup' ? (
              <VlinderDressUpGame
                muted={muted}
                bestScore={bestScores['vlinder-dressup'] || 0}
                locked={isLocked}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('vlinder-dressup', score, dur, done)
                }
              />
            ) : null}
          </div>

          {/* Share Option Below Active Game */}
          <GameShareBar
            gameId={activeGame.id}
            gameName={activeGame.name}
            lastScore={lastPlayedScore}
            siteName={siteName}
          />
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredGames.map((game) => {
              const best = bestScores[game.id] || 0;
              const badgeStyle =
                GENRE_ACCENTS[game.genre] ||
                'bg-[#EAF7E8] text-[#008A2E] border-[#008A2E]/20';
              return (
                <article
                  key={game.id}
                  className="group bg-white border border-[#003B24]/15 rounded-2xl overflow-hidden flex flex-col shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-[#008A2E]/50 transition-all duration-200"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-[#003B24]/10">
                    <GameArtwork gameId={game.id} />
                    {isLocked ? (
                      <div className="absolute inset-0 bg-[#003B24]/70 flex items-center justify-center">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFD43B] text-[#003B24] text-xs font-bold">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Locked</span>
                        </span>
                      </div>
                    ) : null}
                  </div>
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badgeStyle}`}
                      >
                        {game.genre}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num text-[#003B24]/75 font-semibold">
                        <Trophy className="w-3.5 h-3.5 text-[#FFD43B]" aria-hidden="true" />
                        Best: {best}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-base text-[#003B24] group-hover:text-[#008A2E] transition-colors">
                      {game.name}
                    </h2>
                    <p className="text-xs text-[#003B24]/70 mt-1.5 leading-relaxed flex-1">
                      {game.description}
                    </p>
                    <p className="text-[11px] text-[#003B24]/55 mt-3 pt-2.5 border-t border-[#003B24]/10">
                      {game.controlsHint}
                    </p>

                    <button
                      type="button"
                      onClick={() => handleOpenGame(game.id)}
                      className={`mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        isLocked
                          ? 'bg-[#FFD43B] text-[#003B24] hover:bg-[#ffe066]'
                          : 'bg-gradient-to-r from-[#008A2E] to-[#056933] text-white hover:from-[#003B24] hover:to-[#003B24]'
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Unlock with Order ID</span>
                        </>
                      ) : (
                        <span>Play Now</span>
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
