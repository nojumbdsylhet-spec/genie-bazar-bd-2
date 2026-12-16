import { ArrowLeft, Gamepad2, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GAMING_ZONE_GAMES,
  type GameMeta,
  type PublicAnalyticsSummary,
} from '../../types.ts';
import {
  Game2048,
  MemoryMatchGame,
  TicTacToeGame,
  WhackAMoleGame,
} from './games/BoardPuzzleGames.tsx';
import { GameShareBar } from './GameShareBar.tsx';
import {
  BrickBreakerGame,
  FlappyGenieGame,
  SnakeGame,
  SpaceShooterGame,
} from './games/CanvasArcadeGames.tsx';

const BEST_SCORES_KEY = 'geniebazar_game_bests_v1';

interface GamingZoneViewProps {
  analyticsSummary: PublicAnalyticsSummary | null;
  initialGameId?: string | null;
  siteName?: string;
  onActiveGameChange: (gameName: string) => void;
  onGameComplete: (
    gameId: string,
    score: number,
    durationSeconds: number,
    completed: boolean
  ) => void;
  onBackToStore: () => void;
}

function GameArtwork({ gameId }: { gameId: string }) {
  switch (gameId) {
    case 'snake':
      return (
        <svg viewBox="0 0 120 72" className="w-full h-full" aria-hidden="true">
          <rect width="120" height="72" fill="#062619" />
          <rect x="20" y="32" width="12" height="12" rx="2" fill="#008A2E" />
          <rect x="34" y="32" width="12" height="12" rx="2" fill="#008A2E" />
          <rect x="48" y="32" width="12" height="12" rx="2" fill="#008A2E" />
          <rect x="48" y="18" width="12" height="12" rx="2" fill="#22C55E" />
          <circle cx="88" cy="24" r="7" fill="#FFD43B" />
        </svg>
      );
    case 'brick-breaker':
      return (
        <svg viewBox="0 0 120 72" className="w-full h-full" aria-hidden="true">
          <rect width="120" height="72" fill="#062619" />
          <rect x="14" y="12" width="20" height="7" fill="#008A2E" />
          <rect x="38" y="12" width="20" height="7" fill="#16A34A" />
          <rect x="62" y="12" width="20" height="7" fill="#FFD43B" />
          <rect x="86" y="12" width="20" height="7" fill="#EAF7E8" />
          <rect x="14" y="23" width="20" height="7" fill="#FFD43B" />
          <rect x="62" y="23" width="20" height="7" fill="#008A2E" />
          <rect x="86" y="23" width="20" height="7" fill="#16A34A" />
          <circle cx="62" cy="43" r="4.5" fill="#FFFFFF" />
          <rect x="40" y="58" width="40" height="6" rx="3" fill="#FFD43B" />
        </svg>
      );
    case '2048':
      return (
        <svg viewBox="0 0 120 72" className="w-full h-full" aria-hidden="true">
          <rect width="120" height="72" fill="#003B24" />
          <rect x="26" y="10" width="22" height="22" rx="4" fill="#EAF7E8" />
          <text x="37" y="25" textAnchor="middle" fill="#003B24" fontSize="11" fontWeight="700">
            2
          </text>
          <rect x="52" y="10" width="22" height="22" rx="4" fill="#FFD43B" />
          <text x="63" y="25" textAnchor="middle" fill="#003B24" fontSize="11" fontWeight="700">
            16
          </text>
          <rect x="78" y="10" width="22" height="22" rx="4" fill="#008A2E" />
          <text x="89" y="25" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
            64
          </text>
          <rect x="26" y="38" width="48" height="24" rx="4" fill="#FFD43B" />
          <text x="50" y="54" textAnchor="middle" fill="#003B24" fontSize="12" fontWeight="800">
            2048
          </text>
          <rect x="78" y="38" width="22" height="24" rx="4" fill="#0A5C39" />
        </svg>
      );
    case 'flappy-genie':
      return (
        <svg viewBox="0 0 120 72" className="w-full h-full" aria-hidden="true">
          <rect width="120" height="72" fill="#072E1F" />
          <rect x="66" y="0" width="14" height="22" fill="#008A2E" />
          <rect x="64" y="19" width="18" height="4" fill="#FFD43B" />
          <rect x="66" y="46" width="14" height="26" fill="#008A2E" />
          <rect x="64" y="45" width="18" height="4" fill="#FFD43B" />
          <circle cx="38" cy="34" r="9" fill="#FFD43B" />
          <circle cx="42" cy="32" r="2" fill="#003B24" />
        </svg>
      );
    case 'memory-match':
      return (
        <svg viewBox="0 0 120 72" className="w-full h-full" aria-hidden="true">
          <rect width="120" height="72" fill="#EAF7E8" />
          <rect x="18" y="12" width="24" height="48" rx="5" fill="#003B24" />
          <text x="30" y="41" textAnchor="middle" fill="#FFD43B" fontSize="16" fontWeight="700">
            G
          </text>
          <rect x="48" y="12" width="24" height="48" rx="5" fill="#FFD43B" />
          <polygon points="60,26 67,36 60,46 53,36" fill="#003B24" />
          <rect x="78" y="12" width="24" height="48" rx="5" fill="#008A2E" />
          <polygon points="90,26 97,36 90,46 83,36" fill="#FFFFFF" />
        </svg>
      );
    case 'tic-tac-toe':
      return (
        <svg viewBox="0 0 120 72" className="w-full h-full" aria-hidden="true">
          <rect width="120" height="72" fill="#003B24" />
          <line x1="48" y1="10" x2="48" y2="62" stroke="#EAF7E8" strokeOpacity="0.3" strokeWidth="2" />
          <line x1="72" y1="10" x2="72" y2="62" stroke="#EAF7E8" strokeOpacity="0.3" strokeWidth="2" />
          <line x1="26" y1="27" x2="94" y2="27" stroke="#EAF7E8" strokeOpacity="0.3" strokeWidth="2" />
          <line x1="26" y1="45" x2="94" y2="45" stroke="#EAF7E8" strokeOpacity="0.3" strokeWidth="2" />
          <text x="37" y="23" textAnchor="middle" fill="#22C55E" fontSize="14" fontWeight="800">
            X
          </text>
          <text x="60" y="41" textAnchor="middle" fill="#FFD43B" fontSize="14" fontWeight="800">
            O
          </text>
          <text x="83" y="59" textAnchor="middle" fill="#22C55E" fontSize="14" fontWeight="800">
            X
          </text>
        </svg>
      );
    case 'whack-a-mole':
      return (
        <svg viewBox="0 0 120 72" className="w-full h-full" aria-hidden="true">
          <rect width="120" height="72" fill="#062619" />
          <ellipse cx="32" cy="52" rx="14" ry="6" fill="#003B24" stroke="#008A2E" strokeWidth="2" />
          <ellipse cx="60" cy="52" rx="14" ry="6" fill="#003B24" stroke="#008A2E" strokeWidth="2" />
          <ellipse cx="88" cy="52" rx="14" ry="6" fill="#003B24" stroke="#008A2E" strokeWidth="2" />
          <rect x="50" y="24" width="20" height="26" rx="10" fill="#FFD43B" />
          <circle cx="56" cy="34" r="2" fill="#003B24" />
          <circle cx="64" cy="34" r="2" fill="#003B24" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 120 72" className="w-full h-full" aria-hidden="true">
          <rect width="120" height="72" fill="#041C12" />
          <circle cx="34" cy="20" r="8" fill="#008A2E" stroke="#EAF7E8" strokeWidth="1.5" />
          <circle cx="84" cy="24" r="9" fill="#008A2E" stroke="#EAF7E8" strokeWidth="1.5" />
          <rect x="58" y="30" width="4" height="12" fill="#4ADE80" />
          <polygon points="60,46 47,63 73,63" fill="#FFD43B" />
        </svg>
      );
  }
}

export function GamingZoneView({
  analyticsSummary,
  initialGameId,
  siteName,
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
    onActiveGameChange(activeGame ? activeGame.name : '');
    return () => {
      onActiveGameChange('');
    };
  }, [activeGame, onActiveGameChange]);

  useEffect(() => {
    if (initialGameId && GAMING_ZONE_GAMES.some((g) => g.id === initialGameId)) {
      setSelectedGameId(initialGameId);
    }
  }, [initialGameId]);

  const handleOpenGame = (gameId: string) => {
    setSelectedGameId(gameId);
    setLastPlayedScore(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGameStart = useCallback(
    (game: GameMeta) => {
      onActiveGameChange(game.name);
    },
    [onActiveGameChange]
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

  const totalLocalBest = Object.values(bestScores).reduce((sum, n) => sum + (Number(n) || 0), 0);

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6 sm:space-y-8">
      {/* Header Banner */}
      <section className="rounded-2xl bg-[#003B24] text-white p-4 sm:p-8 border border-[#008A2E]/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[#FFD43B]">
              <Gamepad2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>GENIE BAZAR Arcade · 8 Playable HTML5 Games</span>
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight">
              GENIE BAZAR Gaming Zone
            </h1>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Take a break between shopping and play 8 fast HTML5 games directly in your browser on mobile or desktop—no downloads required.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-4 shrink-0">
            <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 sm:px-4 sm:py-3">
              <span className="text-[10px] sm:text-[11px] text-white/70 block">Online Now</span>
              <span className="font-mono-num text-base sm:text-xl font-bold text-[#FFD43B]">
                {analyticsSummary?.online_visitors ?? 1}
              </span>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 sm:px-4 sm:py-3">
              <span className="text-[10px] sm:text-[11px] text-white/70 block">Total Plays</span>
              <span className="font-mono-num text-base sm:text-xl font-bold text-white">
                {analyticsSummary?.total_game_plays ?? 0}
              </span>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 sm:px-4 sm:py-3">
              <span className="text-[10px] sm:text-[11px] text-white/70 block">Best Sum</span>
              <span className="font-mono-num text-base sm:text-xl font-bold text-[#4ADE80]">
                {totalLocalBest}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Active Game Stage */}
      {activeGame ? (
        <section className="bg-white border border-[#003B24]/15 rounded-2xl p-3.5 sm:p-7 space-y-5 sm:space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#003B24]/10 pb-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedGameId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>All 8 Games</span>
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

            <div className="flex items-center gap-2">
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
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  g.id === activeGame.id
                    ? 'bg-[#008A2E] text-white'
                    : 'bg-[#EAF7E8]/70 text-[#003B24] hover:bg-[#EAF7E8]'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>

          {/* Render Selected Game Component */}
          <div className="pt-1">
            {activeGame.id === 'snake' ? (
              <SnakeGame
                muted={muted}
                bestScore={bestScores['snake'] || 0}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('snake', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'brick-breaker' ? (
              <BrickBreakerGame
                muted={muted}
                bestScore={bestScores['brick-breaker'] || 0}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('brick-breaker', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === '2048' ? (
              <Game2048
                muted={muted}
                bestScore={bestScores['2048'] || 0}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('2048', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'flappy-genie' ? (
              <FlappyGenieGame
                muted={muted}
                bestScore={bestScores['flappy-genie'] || 0}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('flappy-genie', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'memory-match' ? (
              <MemoryMatchGame
                muted={muted}
                bestScore={bestScores['memory-match'] || 0}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('memory-match', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'tic-tac-toe' ? (
              <TicTacToeGame
                muted={muted}
                bestScore={bestScores['tic-tac-toe'] || 0}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('tic-tac-toe', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'whack-a-mole' ? (
              <WhackAMoleGame
                muted={muted}
                bestScore={bestScores['whack-a-mole'] || 0}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('whack-a-mole', score, dur, done)
                }
              />
            ) : null}
            {activeGame.id === 'space-shooter' ? (
              <SpaceShooterGame
                muted={muted}
                bestScore={bestScores['space-shooter'] || 0}
                onGameStart={() => handleGameStart(activeGame)}
                onGameEnd={(score, dur, done) =>
                  handleGameFinish('space-shooter', score, dur, done)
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
                      ? 'bg-[#008A2E] text-white'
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
              return (
                <article
                  key={game.id}
                  className="bg-white border border-[#003B24]/12 rounded-xl overflow-hidden flex flex-col hover:border-[#008A2E]/45 transition-colors"
                >
                  <div className="aspect-[16/9] w-full overflow-hidden border-b border-[#003B24]/10">
                    <GameArtwork gameId={game.id} />
                  </div>
                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-center justify-between text-xs text-[#003B24]/60 mb-1">
                      <span className="font-semibold text-[#008A2E]">{game.genre}</span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Trophy className="w-3.5 h-3.5 text-[#FFD43B]" aria-hidden="true" />
                        Best: {best}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-base text-[#003B24]">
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
                      className="mt-3 w-full py-2.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] transition-colors cursor-pointer"
                    >
                      Play Now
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
