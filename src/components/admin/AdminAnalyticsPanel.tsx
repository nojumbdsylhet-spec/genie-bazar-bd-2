import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Gamepad2,
  Loader2,
  Lock,
  Monitor,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Tablet,
  Unlock,
} from 'lucide-react';
import { formatDateTime } from '../../lib/format.ts';
import {
  GAMING_ZONE_GAMES,
  type AdminAnalyticsPayload,
} from '../../types.ts';

interface AdminAnalyticsPanelProps {
  analytics: AdminAnalyticsPayload | null;
  loading: boolean;
  onRefresh: () => void;
  gamingZoneLocked?: boolean;
  togglingGamingLock?: boolean;
  onToggleGamingLock?: (locked: boolean) => void;
  resettingViews?: boolean;
  onResetViews?: () => void;
}

function formatViewLabel(view: string): string {
  switch (view) {
    case 'home':
      return 'Storefront Home';
    case 'product':
      return 'Product Details';
    case 'gaming':
      return 'Gaming Zone';
    case 'checkout':
      return 'Checkout';
    case 'track':
      return 'Order Tracking';
    case 'admin':
      return 'Admin Portal';
    default:
      return view;
  }
}

function DeviceIcon({ device }: { device: string }) {
  if (device === 'mobile') return <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />;
  if (device === 'tablet') return <Tablet className="w-3.5 h-3.5" aria-hidden="true" />;
  return <Monitor className="w-3.5 h-3.5" aria-hidden="true" />;
}

export function AdminAnalyticsPanel({
  analytics,
  loading,
  onRefresh,
  gamingZoneLocked = false,
  togglingGamingLock = false,
  onToggleGamingLock,
  resettingViews = false,
  onResetViews,
}: AdminAnalyticsPanelProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  if (loading && !analytics) {
    return (
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-12 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#008A2E]" />
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-8 text-center space-y-3">
        <p className="text-sm text-[#003B24]/70">Unable to load live analytics right now.</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { summary, active_sessions, game_stats, page_breakdown, daily_traffic, recent_game_plays } =
    analytics;

  const maxDailyMetric = Math.max(
    1,
    ...daily_traffic.flatMap((d) => [d.visitors, d.page_views, d.game_plays])
  );
  const maxPageViews = Math.max(1, ...page_breakdown.map((p) => p.views));

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
            <h1 className="font-display text-xl font-bold text-[#003B24]">
              Visitor &amp; Gaming Analytics
            </h1>
          </div>
          <p className="text-xs text-[#003B24]/65 mt-1">
            Real-time session heartbeats, daily/weekly/monthly visitor counts, page views, and HTML5 arcade statistics (updates every 10s).
          </p>
          {analytics.reset_at ? (
            <p className="text-[11px] font-medium text-[#008A2E] mt-1 font-mono-num">
              Counting views from: {formatDateTime(analytics.reset_at)}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onResetViews ? (
            confirmingReset ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingReset(false);
                    onResetViews();
                  }}
                  disabled={resettingViews}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${resettingViews ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{resettingViews ? 'Resetting...' : 'Confirm Reset'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  disabled={resettingViews}
                  className="px-3 py-2 rounded-lg border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                disabled={resettingViews}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#003B24]/20 text-[#003B24] text-xs font-semibold hover:bg-[#EAF7E8] disabled:opacity-60 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Counter</span>
              </button>
            )
          ) : null}

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{loading ? 'Refreshing...' : 'Refresh Live'}</span>
          </button>
        </div>
      </div>

      {/* Quick Admin Gaming Zone Lock / Unlock Bar */}
      {onToggleGamingLock ? (
        <div className="bg-white border border-[#003B24]/15 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-[#008A2E]" />
              <h2 className="font-display font-bold text-base text-[#003B24]">
                Gaming Zone Access Control ({GAMING_ZONE_GAMES.length} Games)
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  gamingZoneLocked
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                }`}
              >
                {gamingZoneLocked ? 'Locked (Order ID Required)' : 'Unlocked (Open)'}
              </span>
            </div>
            <p className="text-xs text-[#003B24]/70">
              Switch between free open access or locking games so players must order a product and unlock with their Order ID.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={togglingGamingLock || !gamingZoneLocked}
              onClick={() => onToggleGamingLock(false)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                !gamingZoneLocked
                  ? 'bg-[#008A2E] text-white shadow-sm'
                  : 'bg-[#EAF7E8] text-[#003B24] hover:bg-[#d5efd1]'
              } disabled:opacity-75`}
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Unlock Games</span>
            </button>
            <button
              type="button"
              disabled={togglingGamingLock || gamingZoneLocked}
              onClick={() => onToggleGamingLock(true)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                gamingZoneLocked
                  ? 'bg-amber-500 text-[#003B24] shadow-sm'
                  : 'bg-amber-100 text-amber-950 hover:bg-amber-200'
              } disabled:opacity-75`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock (Order ID)</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* 7 KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <span className="text-xs text-[#003B24]/65">Live Online</span>
          <p className="font-mono-num text-2xl font-bold text-[#008A2E] mt-1 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#008A2E] animate-pulse" aria-hidden="true" />
            {summary.online_visitors}
          </p>
          <span className="text-[11px] text-[#003B24]/55">Active in last 60s</span>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <span className="text-xs text-[#003B24]/65">Total Unique</span>
          <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
            {summary.total_unique_visitors.toLocaleString('en-US')}
          </p>
          <span className="text-[11px] text-[#003B24]/55">All-time visitors</span>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <span className="text-xs text-[#003B24]/65">Today&apos;s Visitors</span>
          <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
            {summary.today_visitors.toLocaleString('en-US')}
          </p>
          <span className="text-[11px] text-[#003B24]/55">BST daily window</span>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <span className="text-xs text-[#003B24]/65">Weekly Visitors</span>
          <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
            {summary.weekly_visitors.toLocaleString('en-US')}
          </p>
          <span className="text-[11px] text-[#003B24]/55">Last 7 days</span>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <span className="text-xs text-[#003B24]/65">Monthly Visitors</span>
          <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
            {summary.monthly_visitors.toLocaleString('en-US')}
          </p>
          <span className="text-[11px] text-[#003B24]/55">Last 30 days</span>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <span className="text-xs text-[#003B24]/65">Total Page Views</span>
          <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
            {summary.total_page_views.toLocaleString('en-US')}
          </p>
          <span className="text-[11px] text-[#008A2E] font-mono-num">
            Today: {summary.today_page_views.toLocaleString('en-US')}
          </span>
        </div>

        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
          <span className="text-xs text-[#003B24]/65">Total Game Plays</span>
          <p className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
            {summary.total_game_plays.toLocaleString('en-US')}
          </p>
          <span className="text-[11px] text-[#003B24]/55">
            {GAMING_ZONE_GAMES.length} in-site titles
          </span>
        </div>
      </div>

      {/* 7-Day Traffic Chart & Page Views Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_1fr] gap-6">
        <div className="bg-white border border-[#003B24]/12 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#008A2E]" aria-hidden="true" />
              <h2 className="font-display font-bold text-base text-[#003B24]">
                7-Day Traffic &amp; Activity Trend
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] text-[#003B24]/75">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#003B24]" /> Visitors
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#008A2E]" /> Page Views
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#FFD43B]" /> Game Plays
              </span>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[440px] sm:min-w-0 grid grid-cols-7 gap-2.5 items-end pt-4 h-52 border-b border-[#003B24]/12 pb-3">
              {daily_traffic.map((day) => {
                const vPct = Math.max(4, Math.round((day.visitors / maxDailyMetric) * 100));
                const pvPct = Math.max(4, Math.round((day.page_views / maxDailyMetric) * 100));
                const gpPct = Math.max(4, Math.round((day.game_plays / maxDailyMetric) * 100));
                return (
                  <div
                    key={day.date}
                    className="flex flex-col items-center h-full justify-end gap-2"
                    title={`${day.date}: ${day.visitors} visitors, ${day.page_views} views, ${day.game_plays} game plays`}
                  >
                    <div className="w-full flex items-end justify-center gap-1 h-36">
                      <div
                        className="w-2.5 sm:w-3 rounded-t bg-[#003B24] transition-all"
                        style={{ height: `${day.visitors > 0 ? vPct : 3}%` }}
                      />
                      <div
                        className="w-2.5 sm:w-3 rounded-t bg-[#008A2E] transition-all"
                        style={{ height: `${day.page_views > 0 ? pvPct : 3}%` }}
                      />
                      <div
                        className="w-2.5 sm:w-3 rounded-t bg-[#FFD43B] transition-all"
                        style={{ height: `${day.game_plays > 0 ? gpPct : 3}%` }}
                      />
                    </div>
                    <div className="text-center leading-tight">
                      <span className="font-mono-num text-[10px] text-[#003B24]/65 block">
                        {day.date.slice(5)}
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold text-[#003B24]">
                        {day.visitors}/{day.page_views}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Page Breakdown */}
        <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-4">
          <h2 className="font-display font-bold text-base text-[#003B24]">
            Page Views Breakdown
          </h2>

          {page_breakdown.length === 0 ? (
            <p className="text-xs text-[#003B24]/60 py-8 text-center">
              No page views recorded yet.
            </p>
          ) : (
            <div className="space-y-3.5">
              {page_breakdown.map((p) => {
                const widthPct = Math.max(4, Math.round((p.views / maxPageViews) * 100));
                return (
                  <div key={p.view_name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#003B24]">
                        {formatViewLabel(p.view_name)}
                      </span>
                      <span className="font-mono-num text-[#003B24]/75">
                        {p.views.toLocaleString('en-US')} views · {p.unique_visitors} unique
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EAF7E8] overflow-hidden">
                      <div
                        className="h-full bg-[#008A2E] rounded-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Real-Time Active Visitors Table */}
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-[#003B24]">
              Real-Time Visitor Tracking
            </h2>
            <p className="text-xs text-[#003B24]/65">
              Live sessions currently active across the store and Gaming Zone.
            </p>
          </div>
          <span className="font-mono-num text-xs font-bold text-[#008A2E] whitespace-nowrap">
            {active_sessions.length} Active Session(s)
          </span>
        </div>

        {active_sessions.length === 0 ? (
          <p className="text-xs text-[#003B24]/60 py-6 text-center">
            No active visitor sessions in the last 60 seconds.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead>
                <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                  <th className="py-2.5 pr-4">Visitor ID</th>
                  <th className="py-2.5 pr-4">Current Page</th>
                  <th className="py-2.5 pr-4">Active Game</th>
                  <th className="py-2.5 pr-4">Device</th>
                  <th className="py-2.5 pr-4">Started</th>
                  <th className="py-2.5 text-right">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#003B24]/10">
                {active_sessions.map((s) => (
                  <tr key={s.session_id} className="hover:bg-[#EAF7E8]/35">
                    <td className="py-2.5 pr-4 font-mono-num font-semibold text-[#003B24]">
                      {s.visitor_code}
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-medium text-[#003B24]">
                      {formatViewLabel(s.current_view)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs font-semibold text-[#008A2E]">
                      {s.current_game || '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-[#003B24]/75">
                      <span className="inline-flex items-center gap-1.5 capitalize">
                        <DeviceIcon device={s.device_type} />
                        {s.device_type}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono-num text-xs text-[#003B24]/65">
                      {formatDateTime(s.first_seen_at)}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-xs text-[#003B24]/65">
                      {formatDateTime(s.last_seen_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Game Play Statistics Table */}
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Gamepad2 className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
          <h2 className="font-display font-bold text-base text-[#003B24]">
            Game Play Statistics
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left whitespace-nowrap">
            <thead>
              <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                <th className="py-2.5 pr-4">Game Title</th>
                <th className="py-2.5 pr-4 text-right">Playing Now</th>
                <th className="py-2.5 pr-4 text-right">Total Plays</th>
                <th className="py-2.5 pr-4 text-right">Unique Players</th>
                <th className="py-2.5 pr-4 text-right">High Score</th>
                <th className="py-2.5 pr-4 text-right">Avg Duration</th>
                <th className="py-2.5 text-right">Last Played</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#003B24]/10">
              {game_stats.map((g) => (
                <tr key={g.game_id} className="hover:bg-[#EAF7E8]/35">
                  <td className="py-3 pr-4 font-semibold text-[#003B24]">
                    {g.game_name}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono-num font-semibold text-[#008A2E]">
                    {g.active_players}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono-num font-bold text-[#003B24]">
                    {g.total_plays.toLocaleString('en-US')}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono-num text-[#003B24]/80">
                    {g.unique_players.toLocaleString('en-US')}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono-num font-bold text-[#008A2E]">
                    {g.high_score.toLocaleString('en-US')}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono-num text-xs text-[#003B24]/75">
                    {g.avg_duration_seconds}s
                  </td>
                  <td className="py-3 text-right font-mono-num text-xs text-[#003B24]/65">
                    {g.last_played_at ? formatDateTime(g.last_played_at) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Completed Game Plays */}
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-4 sm:p-6 space-y-4">
        <h2 className="font-display font-bold text-base text-[#003B24]">
          Recent Game Sessions
        </h2>

        {recent_game_plays.length === 0 ? (
          <p className="text-xs text-[#003B24]/60 py-6 text-center">
            No completed game sessions recorded yet. Open the Gaming Zone to test any of the {GAMING_ZONE_GAMES.length} games.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead>
                <tr className="border-b border-[#003B24]/10 text-xs text-[#003B24]/60">
                  <th className="py-2.5 pr-4">Player ID</th>
                  <th className="py-2.5 pr-4">Game</th>
                  <th className="py-2.5 pr-4 text-right">Score</th>
                  <th className="py-2.5 pr-4 text-right">Duration</th>
                  <th className="py-2.5 text-right">Played At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#003B24]/10">
                {recent_game_plays.map((play) => (
                  <tr key={play.id} className="hover:bg-[#EAF7E8]/35">
                    <td className="py-2.5 pr-4 font-mono-num font-semibold text-[#003B24]">
                      {play.visitor_code}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-[#003B24]">
                      {play.game_name}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono-num font-bold text-[#008A2E]">
                      {play.score.toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono-num text-xs text-[#003B24]/75">
                      {play.duration_seconds}s
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-xs text-[#003B24]/65">
                      {formatDateTime(play.played_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
