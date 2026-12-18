import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  Clock,
  CloudSun,
  ExternalLink,
  Globe,
  Loader2,
  Newspaper,
  Plus,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatDateTime } from '../../lib/format.ts';
import type {
  AdminCommunityPayload,
  CommunityFeatureFlags,
  DailyNewsConfig,
  NewsArticle,
} from '../../types.ts';

interface AdminCommunityPanelProps {
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  showMsg: (type: 'ok' | 'err', text: string) => void;
  onFeatureFlagsUpdated?: (flags: CommunityFeatureFlags) => void;
}

export function AdminCommunityPanel({
  apiFetch,
  showMsg,
  onFeatureFlagsUpdated,
}: AdminCommunityPanelProps) {
  const [data, setData] = useState<AdminCommunityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');

  // Custom Quiz Question Form
  const [quizCategory, setQuizCategory] = useState<'Islamic' | 'General Knowledge'>(
    'Islamic'
  );
  const [quizQuestion, setQuizQuestion] = useState('');
  const [quizOptions, setQuizOptions] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);
  const [quizCorrectIndex, setQuizCorrectIndex] = useState(0);
  const [quizExplanation, setQuizExplanation] = useState('');

  // Add News Source Form
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceTrusted, setSourceTrusted] = useState(true);

  // News Queue Sub-tab
  const [newsTab, setNewsTab] = useState<'latest' | 'pending'>('latest');

  // Editable News Config
  const [newsConfigDraft, setNewsConfigDraft] = useState<DailyNewsConfig>({
    auto_collect: true,
    auto_publish_verified: true,
    expiry_hours: 24,
    archive_retention_days: 0,
  });

  const loadFeaturesOverview = useCallback(async () => {
    setLoading(true);
    try {
      const payload = (await apiFetch('/api/admin/features')) as AdminCommunityPayload;
      setData(payload);
      setNewsConfigDraft(payload.news.config);
      onFeatureFlagsUpdated?.(payload.flags);
    } catch (err) {
      showMsg(
        'err',
        err instanceof Error ? err.message : 'Failed to load daily features.'
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onFeatureFlagsUpdated, showMsg]);

  useEffect(() => {
    loadFeaturesOverview();
  }, [loadFeaturesOverview]);

  const handleToggleFlag = async (key: keyof CommunityFeatureFlags) => {
    if (!data || busyAction) return;
    setBusyAction(`flag:${key}`);
    try {
      const next = { ...data.flags, [key]: !data.flags[key] };
      const res = (await apiFetch('/api/admin/features/flags', {
        method: 'PUT',
        body: JSON.stringify(next),
      })) as { flags: CommunityFeatureFlags };
      setData((prev) => (prev ? { ...prev, flags: res.flags } : prev));
      onFeatureFlagsUpdated?.(res.flags);
      showMsg('ok', 'Feature visibility updated cleanly on website header.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to toggle feature.');
    } finally {
      setBusyAction('');
    }
  };

  const handleRefreshQuiz = async () => {
    setBusyAction('quiz-refresh');
    try {
      const res = await apiFetch('/api/admin/features/quiz/refresh', { method: 'POST' });
      setData((prev) => (prev ? { ...prev, quiz: res.quiz } : prev));
      showMsg('ok', "Today's Daily Quiz refreshed.");
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Quiz refresh failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleCleanupQuiz = async () => {
    setBusyAction('quiz-cleanup');
    try {
      const res = await apiFetch('/api/admin/features/quiz/cleanup', { method: 'POST' });
      setData((prev) => (prev ? { ...prev, quiz: res.quiz } : prev));
      showMsg('ok', 'Quizzes older than 3 days cleaned up automatically.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Quiz cleanup failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleAddQuizQuestion = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = quizOptions.map((o) => o.trim()).filter(Boolean);
    if (!quizQuestion.trim() || cleaned.length < 2) {
      showMsg('err', 'Enter a question and at least 2 options.');
      return;
    }
    setBusyAction('quiz-add');
    try {
      const res = await apiFetch('/api/admin/features/quiz/question', {
        method: 'POST',
        body: JSON.stringify({
          category: quizCategory,
          question: quizQuestion.trim(),
          options: cleaned,
          correctIndex: Math.min(cleaned.length - 1, quizCorrectIndex),
          explanation: quizExplanation.trim(),
        }),
      });
      setData((prev) => (prev ? { ...prev, quiz: res.quiz } : prev));
      setQuizQuestion('');
      setQuizOptions(['', '', '', '']);
      setQuizCorrectIndex(0);
      setQuizExplanation('');
      showMsg('ok', "Added custom question to today's Daily Quiz.");
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to add question.');
    } finally {
      setBusyAction('');
    }
  };

  const handleCleanupPuzzle = async () => {
    setBusyAction('puzzle-cleanup');
    try {
      const res = await apiFetch('/api/admin/features/puzzle/cleanup', {
        method: 'POST',
      });
      setData((prev) => (prev ? { ...prev, puzzle: res.puzzle } : prev));
      showMsg('ok', 'Daily puzzles older than 3 days removed cleanly.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Puzzle cleanup failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleAddNewsSource = async (e: FormEvent) => {
    e.preventDefault();
    if (!sourceUrl.trim()) return;
    setBusyAction('news-add-source');
    try {
      const res = (await apiFetch('/api/admin/features/news/sources', {
        method: 'POST',
        body: JSON.stringify({
          name: sourceName.trim(),
          url: sourceUrl.trim(),
          trusted: sourceTrusted,
        }),
      })) as {
        overview: AdminCommunityPayload;
        collectedCount: number;
        publishedCount: number;
        pendingCount: number;
      };
      setData(res.overview);
      setSourceName('');
      setSourceUrl('');
      showMsg(
        'ok',
        `Approved news source added. Collected ${res.collectedCount} articles (${res.publishedCount} verified/published, ${res.pendingCount} pending review).`
      );
    } catch (err) {
      showMsg(
        'err',
        err instanceof Error ? err.message : 'Unable to add approved news source.'
      );
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleNewsSource = async (
    id: string,
    patch: { is_active?: boolean; trusted?: boolean }
  ) => {
    setBusyAction(`src:${id}`);
    try {
      const res = await apiFetch(`/api/admin/features/news/sources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setData(res.overview);
      showMsg('ok', 'News source updated.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to update source.');
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteNewsSource = async (id: string) => {
    setBusyAction(`src-del:${id}`);
    try {
      const res = await apiFetch(`/api/admin/features/news/sources/${id}`, {
        method: 'DELETE',
      });
      setData(res.overview);
      showMsg('ok', 'Approved news source removed.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to delete source.');
    } finally {
      setBusyAction('');
    }
  };

  const handleCollectNewsNow = async () => {
    setBusyAction('news-collect');
    try {
      const res = (await apiFetch('/api/admin/features/news/collect', {
        method: 'POST',
      })) as {
        overview: AdminCommunityPayload;
        collectedCount: number;
        publishedCount: number;
        pendingCount: number;
      };
      setData(res.overview);
      showMsg(
        'ok',
        `News sync complete: ${res.collectedCount} new items (${res.publishedCount} published, ${res.pendingCount} pending verification).`
      );
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'News collection failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveNewsConfig = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction('news-config');
    try {
      const res = (await apiFetch('/api/admin/features/news/config', {
        method: 'PUT',
        body: JSON.stringify(newsConfigDraft),
      })) as { config: DailyNewsConfig };
      setNewsConfigDraft(res.config);
      setData((prev) =>
        prev ? { ...prev, news: { ...prev.news, config: res.config } } : prev
      );
      showMsg('ok', `Daily News rules saved (${res.config.expiry_hours}-hour auto-delete enabled).`);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to save config.');
    } finally {
      setBusyAction('');
    }
  };

  const handleArticleAction = async (
    articleId: string,
    action: 'publish' | 'archive' | 'delete'
  ) => {
    setBusyAction(`art:${articleId}:${action}`);
    try {
      const res = await apiFetch(`/api/admin/features/news/articles/${articleId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      setData(res.overview);
      showMsg(
        'ok',
        action === 'publish'
          ? 'Article verified and published.'
          : action === 'archive'
          ? 'Article moved to 3-day Archive.'
          : 'Article deleted permanently.'
      );
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Article action failed.');
    } finally {
      setBusyAction('');
    }
  };

  if (loading || !data) {
    return (
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-12 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#008A2E]" />
      </div>
    );
  }

  const flagCards: Array<{
    key: keyof CommunityFeatureFlags;
    title: string;
    subtitle: string;
    icon: typeof Clock;
    statusText: string;
  }> = [
    {
      key: 'prayer_times_enabled',
      title: 'Prayer Times',
      subtitle: 'Device GPS 5-waqt schedule, live Digital Clock, Browser Alert & Azan Mute',
      icon: Clock,
      statusText: 'Uses Browser Geolocation + Solar Math',
    },
    {
      key: 'daily_quiz_enabled',
      title: 'Daily Quiz',
      subtitle: `Islamic & General Knowledge (${data.quiz.today.questions.length} today, ${data.quiz.archive.length} archive days)`,
      icon: BookOpen,
      statusText: '3-Day Archive + Auto Cleanup',
    },
    {
      key: 'weather_update_enabled',
      title: 'Weather Update',
      subtitle: 'Device Location + Open-Meteo live temp, rain chance & 5-day forecast',
      icon: CloudSun,
      statusText: 'Live Open-Meteo API + City Search',
    },
    {
      key: 'puzzle_zone_enabled',
      title: 'Puzzle Zone',
      subtitle: `Daily 6×6 Sudoku, Math & Word Challenge (${data.puzzle.archive.length} archive days)`,
      icon: Puzzle,
      statusText: '3-Day Retention + Auto Cleanup',
    },
    {
      key: 'daily_news_enabled',
      title: 'Daily News',
      subtitle: `${data.news.sources.length} BD channels · ${data.news.latest.length} live (<${data.news.config.expiry_hours}h)`,
      icon: Newspaper,
      statusText: `${data.news.config.expiry_hours}h Auto-Delete · Source-Free Reader`,
    },
  ];

  const activeArticles: NewsArticle[] =
    newsTab === 'pending' ? data.news.pending : data.news.latest;

  return (
    <div className="space-y-6">
      {/* Header + Refresh */}
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-[#003B24] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#008A2E]" />
              <span>Five Automated Daily Features</span>
            </h1>
            <p className="text-xs text-[#003B24]/70 mt-1">
              Toggle each feature ON/OFF on the storefront header, manage Quiz &amp; Puzzle 3-day archives, and configure Approved Daily News Websites.
            </p>
          </div>
          <button
            type="button"
            onClick={loadFeaturesOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload Status</span>
          </button>
        </div>

        {/* 5 Feature ON/OFF Switches */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {flagCards.map((item) => {
            const Icon = item.icon;
            const enabled = data.flags[item.key];
            const isBusy = busyAction === `flag:${item.key}`;
            return (
              <div
                key={item.key}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  enabled
                    ? 'bg-[#EAF7E8]/55 border-[#008A2E]/35'
                    : 'bg-gray-50 border-[#003B24]/15 opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="w-9 h-9 rounded-lg bg-white border border-[#003B24]/12 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[#008A2E]" />
                    </span>
                    <div>
                      <h2 className="font-display font-bold text-sm text-[#003B24]">
                        {item.title}
                      </h2>
                      <p className="text-[11px] text-[#003B24]/70 mt-0.5 leading-relaxed">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => handleToggleFlag(item.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                      enabled
                        ? 'bg-[#008A2E] text-white hover:bg-[#003B24]'
                        : 'bg-white border border-[#003B24]/25 text-[#003B24] hover:bg-[#EAF7E8]'
                    }`}
                  >
                    {isBusy ? '...' : enabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="text-[11px] font-medium text-[#008A2E] flex items-center gap-1.5 pt-2 border-t border-[#003B24]/10">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.statusText}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Daily News Source Manager & Verification */}
      <section className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#003B24] flex items-center gap-2">
              <Newspaper className="w-5 h-5 text-[#008A2E]" />
              <span>Daily News — News Channels ({data.news.sources.length}) &amp; {data.news.config.expiry_hours}-Hour Auto-Delete</span>
            </h2>
            <p className="text-xs text-[#003B24]/70 mt-0.5">
              Visitors read news directly inside GENIE BAZAR with zero external source links or redirects. Posts stay visible up to {data.news.config.expiry_hours} hours and auto-delete permanently afterward.
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction === 'news-collect' || data.news.sources.length === 0}
            onClick={handleCollectNewsNow}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] disabled:opacity-50 cursor-pointer"
          >
            {busyAction === 'news-collect' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>Collect &amp; Verify News Now</span>
          </button>
        </div>

        {/* Add Approved News Source URL */}
        <form
          onSubmit={handleAddNewsSource}
          className="rounded-xl bg-[#EAF7E8]/45 border border-[#003B24]/12 p-4 space-y-3"
        >
          <h3 className="text-xs font-bold text-[#003B24] uppercase tracking-wide">
            Add Approved News Website URL
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              type="text"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="Source Name (e.g. Prothom Alo / BBC News)"
              className="sm:col-span-4 h-10 px-3 rounded-lg border border-[#003B24]/20 bg-white text-sm text-[#003B24] focus:border-[#008A2E] focus:outline-none"
            />
            <input
              type="url"
              required
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://example.com or https://example.com/rss.xml"
              className="sm:col-span-5 h-10 px-3 rounded-lg border border-[#003B24]/20 bg-white text-sm text-[#003B24] focus:border-[#008A2E] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyAction === 'news-add-source'}
              className="sm:col-span-3 h-10 px-4 rounded-lg bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{busyAction === 'news-add-source' ? 'Adding...' : 'Add News URL'}</span>
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#003B24] cursor-pointer">
            <input
              type="checkbox"
              checked={sourceTrusted}
              onChange={(e) => setSourceTrusted(e.target.checked)}
              className="w-4 h-4 accent-[#008A2E]"
            />
            <span>
              Mark source as Trusted (auto-verify &amp; auto-publish matching articles when enabled)
            </span>
          </label>
        </form>

        {/* Approved Sources Table / List */}
        {data.news.sources.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#003B24]/25 p-5 text-xs text-[#003B24]/75 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#008A2E] shrink-0" />
            <span>
              No approved news sources added yet. Add a trusted news website or RSS feed URL above to begin collecting verified news.
            </span>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {data.news.sources.map((src) => (
              <div
                key={src.id}
                className="rounded-xl border border-[#003B24]/15 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Globe className="w-4 h-4 text-[#008A2E] shrink-0" />
                    <span className="font-bold text-sm text-[#003B24]">{src.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        src.last_status === 'ok'
                          ? 'bg-emerald-100 text-emerald-900'
                          : src.last_status === 'error'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {src.last_status.toUpperCase()}
                    </span>
                    {src.trusted ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#EAF7E8] text-[#008A2E] text-[11px] font-semibold">
                        Trusted
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-[#003B24]/70 break-all">{src.url}</p>
                  {src.last_message ? (
                    <p
                      className={`text-[11px] ${
                        src.last_status === 'error' ? 'text-red-700' : 'text-[#003B24]/65'
                      }`}
                    >
                      {src.last_message}
                      {src.last_checked_at
                        ? ` · Checked ${formatDateTime(src.last_checked_at)}`
                        : ''}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleNewsSource(src.id, { is_active: !src.is_active })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      src.is_active
                        ? 'bg-[#008A2E] text-white'
                        : 'bg-gray-100 text-[#003B24]'
                    }`}
                  >
                    {src.is_active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleNewsSource(src.id, { trusted: !src.trusted })
                    }
                    className="px-3 py-1.5 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
                  >
                    {src.trusted ? 'Trusted ✓' : 'Hold for Review'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNewsSource(src.id)}
                    aria-label={`Delete ${src.name}`}
                    className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Automation & Archive Retention Rules */}
        <form
          onSubmit={handleSaveNewsConfig}
          className="rounded-xl border border-[#003B24]/15 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <label className="flex items-center gap-2 text-xs font-semibold text-[#003B24] h-10">
            <input
              type="checkbox"
              checked={newsConfigDraft.auto_collect}
              onChange={(e) =>
                setNewsConfigDraft({ ...newsConfigDraft, auto_collect: e.target.checked })
              }
              className="w-4 h-4 accent-[#008A2E]"
            />
            <span>Auto-Collect Updates</span>
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#003B24] h-10">
            <input
              type="checkbox"
              checked={newsConfigDraft.auto_publish_verified}
              onChange={(e) =>
                setNewsConfigDraft({
                  ...newsConfigDraft,
                  auto_publish_verified: e.target.checked,
                })
              }
              className="w-4 h-4 accent-[#008A2E]"
            />
            <span>Auto-Publish Verified</span>
          </label>
          <div>
            <label className="block text-[11px] font-semibold text-[#003B24]/70 mb-1">
              Post Lifetime (Hours · Default 24h)
            </label>
            <input
              type="number"
              min={1}
              max={24}
              value={newsConfigDraft.expiry_hours}
              onChange={(e) =>
                setNewsConfigDraft({
                  ...newsConfigDraft,
                  expiry_hours: Math.max(1, Math.min(24, Number(e.target.value) || 24)),
                })
              }
              className="w-full h-9 px-2.5 rounded-lg border border-[#003B24]/20 text-xs font-mono-num"
            />
          </div>
          <div className="h-9 px-3 rounded-lg bg-[#EAF7E8] border border-[#008A2E]/20 flex items-center text-[11px] font-semibold text-[#003B24]">
            Auto-Delete: After {newsConfigDraft.expiry_hours}h
          </div>
          <button
            type="submit"
            disabled={busyAction === 'news-config'}
            className="h-9 px-4 rounded-lg bg-[#003B24] text-white text-xs font-bold hover:bg-[#008A2E] cursor-pointer"
          >
            Save News Rules
          </button>
        </form>

        {/* News Verification & Live Moderation Tabs */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#003B24]/10 pb-3">
            <button
              type="button"
              onClick={() => setNewsTab('latest')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                newsTab === 'latest'
                  ? 'bg-[#008A2E] text-white'
                  : 'bg-[#EAF7E8] text-[#003B24]'
              }`}
            >
              Published Live &lt;{data.news.config.expiry_hours}h ({data.news.latest.length})
            </button>
            <button
              type="button"
              onClick={() => setNewsTab('pending')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                newsTab === 'pending'
                  ? 'bg-[#FFD43B] text-[#003B24]'
                  : 'bg-[#EAF7E8] text-[#003B24]'
              }`}
            >
              Pending Verification ({data.news.pending.length})
            </button>
          </div>

          {activeArticles.length === 0 ? (
            <p className="text-xs text-[#003B24]/65 py-4">
              No articles currently in this queue.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {activeArticles.map((art) => (
                <div
                  key={art.id}
                  className="rounded-xl border border-[#003B24]/12 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="text-[#008A2E]">{art.source_name}</span>
                      <span className="text-[#003B24]/60 font-mono-num">
                        {formatDateTime(art.published_at)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#003B24]/70">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#008A2E]" />
                        {art.verification_note}
                      </span>
                    </div>
                    <h4 className="font-semibold text-sm text-[#003B24]">
                      {art.title}
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <a
                      href={art.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg border border-[#003B24]/15 text-[#003B24] hover:bg-[#EAF7E8]"
                      title="Admin reference link (hidden on website)"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    {art.status !== 'published' ? (
                      <button
                        type="button"
                        onClick={() => handleArticleAction(art.id, 'publish')}
                        className="px-2.5 py-1.5 rounded-lg bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
                      >
                        Approve &amp; Publish
                      </button>
                    ) : (
                      <span className="px-2.5 py-1.5 rounded-lg bg-[#EAF7E8] text-[#003B24] text-[11px] font-semibold">
                        Expires {formatDateTime(art.expires_at)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleArticleAction(art.id, 'delete')}
                      className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      title="Delete article permanently"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Daily Quiz & Puzzle Zone Admin Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Daily Quiz Controls */}
        <section className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#003B24] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#008A2E]" />
                <span>Daily Quiz Controls</span>
              </h2>
              <p className="text-xs text-[#003B24]/70">
                Today ({data.quiz.today.date}): {data.quiz.today.questions.length} questions · Archive: {data.quiz.archive.length} day(s) kept for 3 days.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleRefreshQuiz}
                className="px-3 py-1.5 rounded-lg bg-[#EAF7E8] text-[#003B24] text-xs font-semibold hover:bg-[#d5efd1] cursor-pointer"
              >
                Refresh Today
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleCleanupQuiz}
                className="px-3 py-1.5 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 inline mr-1" />
                3-Day Cleanup
              </button>
            </div>
          </div>

          <form onSubmit={handleAddQuizQuestion} className="space-y-3 pt-2 border-t border-[#003B24]/10">
            <h3 className="text-xs font-bold text-[#003B24]">
              Add Custom Question to Today&apos;s Quiz
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={quizCategory}
                onChange={(e) =>
                  setQuizCategory(
                    e.target.value === 'Islamic' ? 'Islamic' : 'General Knowledge'
                  )
                }
                className="h-9 px-3 rounded-lg border border-[#003B24]/20 text-xs bg-white"
              >
                <option value="Islamic">Islamic</option>
                <option value="General Knowledge">General Knowledge</option>
              </select>
              <select
                value={quizCorrectIndex}
                onChange={(e) => setQuizCorrectIndex(Number(e.target.value))}
                className="h-9 px-3 rounded-lg border border-[#003B24]/20 text-xs bg-white"
              >
                <option value={0}>Correct Option: #1</option>
                <option value={1}>Correct Option: #2</option>
                <option value={2}>Correct Option: #3</option>
                <option value={3}>Correct Option: #4</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={quizQuestion}
              onChange={(e) => setQuizQuestion(e.target.value)}
              placeholder="Write quiz question..."
              className="w-full h-10 px-3 rounded-lg border border-[#003B24]/20 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {quizOptions.map((opt, i) => (
                <input
                  key={i}
                  type="text"
                  required={i < 2}
                  value={opt}
                  onChange={(e) => {
                    const copy: [string, string, string, string] = [...quizOptions];
                    copy[i] = e.target.value;
                    setQuizOptions(copy);
                  }}
                  placeholder={`Option ${i + 1}${i < 2 ? ' *' : ''}`}
                  className="h-9 px-3 rounded-lg border border-[#003B24]/20 text-xs"
                />
              ))}
            </div>
            <input
              type="text"
              value={quizExplanation}
              onChange={(e) => setQuizExplanation(e.target.value)}
              placeholder="Short explanation (optional)"
              className="w-full h-9 px-3 rounded-lg border border-[#003B24]/20 text-xs"
            />
            <button
              type="submit"
              disabled={busyAction === 'quiz-add'}
              className="px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
            >
              Add Question to Today&apos;s Quiz
            </button>
          </form>
        </section>

        {/* Puzzle Zone & Weather / Prayer Transparency */}
        <section className="bg-white border border-[#003B24]/12 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#003B24] flex items-center gap-2">
                <Puzzle className="w-5 h-5 text-[#008A2E]" />
                <span>Puzzle Zone &amp; System Health</span>
              </h2>
              <p className="text-xs text-[#003B24]/70">
                Daily 6×6 Sudoku, Math &amp; Word Challenges auto-publish daily and purge after 3 days.
              </p>
            </div>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={handleCleanupPuzzle}
              className="px-3 py-1.5 rounded-lg border border-[#003B24]/20 text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 inline mr-1" />
              3-Day Cleanup
            </button>
          </div>

          <div className="rounded-xl bg-[#EAF7E8]/45 border border-[#003B24]/12 p-4 space-y-2.5 text-xs text-[#003B24]">
            <p className="font-bold">Live System &amp; API Integration Notes</p>
            <ul className="space-y-1.5 list-disc pl-4 text-[#003B24]/80">
              <li>
                <strong>Prayer Times:</strong> Uses browser device GPS (with friendly fallback notice if denied), live Real-Time Digital Clock + Date, and Azan Sound strictly OFF by default.
              </li>
              <li>
                <strong>Weather Update:</strong> Fetches live Open-Meteo forecasts using visitor GPS or city search; displays clear message if permission denied or API unreachable.
              </li>
              <li>
                <strong>Daily Quiz:</strong> Published for <strong>{data.quiz.today.date}</strong> with {data.quiz.archive.length} archived day(s) (auto-deleted after 3 days).
              </li>
              <li>
                <strong>Puzzle Zone:</strong> Published for <strong>{data.puzzle.today.date}</strong> with {data.puzzle.archive.length} archived day(s) (auto-deleted after 3 days).
              </li>
              <li>
                <strong>Daily News:</strong> Last checked:{' '}
                {data.news.lastCollectedAt
                  ? formatDateTime(data.news.lastCollectedAt)
                  : 'Waiting for approved news sources'}
                .
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
