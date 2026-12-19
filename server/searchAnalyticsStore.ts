import {
  cleanSearchKeyword,
  normalizeSearchText,
} from '../src/lib/smartSearch.ts';
import type {
  AdminSearchAnalyticsPayload,
  SearchAnalyticsCategoryStat,
  SearchAnalyticsProductStat,
  SearchAnalyticsTrendingItem,
  SearchEventRecord,
  SearchKeywordRecord,
  SearchResultStatus,
} from '../src/types.ts';
import { getDb } from './db.ts';
import {
  getSupabaseAdmin,
  hasSupabaseServiceRole,
  isSupabaseConfigured,
  isSupabaseSchemaReady,
} from './supabaseClient.ts';

const COMPAT_SETTINGS_KEY = '_gb_search_analytics_v1';
const MAX_COMPAT_EVENTS = 1500;
const MAX_COMPAT_KEYWORDS = 800;

interface CompatStoreBlob {
  nextKeywordId: number;
  nextEventId: number;
  keywords: SearchKeywordRecord[];
  events: SearchEventRecord[];
}

function emptyCompatBlob(): CompatStoreBlob {
  return {
    nextKeywordId: 1,
    nextEventId: 1,
    keywords: [],
    events: [],
  };
}

let cachedTableState: { ready: boolean; checkedAt: number } = {
  ready: false,
  checkedAt: 0,
};

async function hasSupabaseSearchTables(force = false): Promise<boolean> {
  if (!isSupabaseConfigured() || !hasSupabaseServiceRole()) return false;
  const schemaReady = await isSupabaseSchemaReady();
  if (!schemaReady) return false;

  const now = Date.now();
  if (!force && cachedTableState.ready) return true;
  if (!force && now - cachedTableState.checkedAt < 10_000) {
    return cachedTableState.ready;
  }

  cachedTableState.checkedAt = now;
  try {
    const admin = getSupabaseAdmin();
    const [kRes, eRes] = await Promise.all([
      admin.from('search_keywords').select('id').limit(1),
      admin.from('search_events').select('id').limit(1),
    ]);
    const ok = !kRes.error && !eRes.error;
    cachedTableState.ready = ok;
    return ok;
  } catch {
    cachedTableState.ready = false;
    return false;
  }
}

async function readCompatBlob(): Promise<CompatStoreBlob> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('store_settings')
    .select('value')
    .eq('key', COMPAT_SETTINGS_KEY)
    .maybeSingle();

  if (error || !data?.value) return emptyCompatBlob();
  try {
    const parsed = JSON.parse(String(data.value)) as Partial<CompatStoreBlob>;
    return {
      nextKeywordId: Number(parsed.nextKeywordId || 1),
      nextEventId: Number(parsed.nextEventId || 1),
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch {
    return emptyCompatBlob();
  }
}

async function writeCompatBlob(blob: CompatStoreBlob): Promise<void> {
  const admin = getSupabaseAdmin();
  const trimmed: CompatStoreBlob = {
    nextKeywordId: blob.nextKeywordId,
    nextEventId: blob.nextEventId,
    keywords: blob.keywords
      .sort((a, b) => b.search_count - a.search_count || b.last_searched_at.localeCompare(a.last_searched_at))
      .slice(0, MAX_COMPAT_KEYWORDS),
    events: blob.events
      .sort((a, b) => b.searched_at.localeCompare(a.searched_at))
      .slice(0, MAX_COMPAT_EVENTS),
  };

  const { error } = await admin.from('store_settings').upsert(
    {
      key: COMPAT_SETTINGS_KEY,
      value: JSON.stringify(trimmed),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) {
    throw new Error(error.message || 'Unable to save search analytics data.');
  }
}

// Simple lightweight in-memory throttle to avoid accidental duplicate rapid-fire tracking
const recentTrackKeys = new Map<string, number>();

export function shouldThrottleSearchTrack(dedupeKey: string): boolean {
  const now = Date.now();
  if (recentTrackKeys.size > 2000) {
    for (const [k, ts] of recentTrackKeys.entries()) {
      if (now - ts > 15_000) recentTrackKeys.delete(k);
    }
  }
  const prev = recentTrackKeys.get(dedupeKey);
  if (prev && now - prev < 4000) {
    return true;
  }
  recentTrackKeys.set(dedupeKey, now);
  return false;
}

export interface RecordSearchInput {
  keyword: string;
  resultCount: number;
  categoryName: string;
  topProductId: number | null;
  topProductName: string;
}

export async function recordSearchAnalytics(input: RecordSearchInput): Promise<void> {
  const keyword = cleanSearchKeyword(input.keyword);
  const keywordNorm = normalizeSearchText(keyword);
  if (!keywordNorm || keywordNorm.length < 1) return;

  const resultCount = Math.max(0, Math.floor(Number(input.resultCount) || 0));
  const status: SearchResultStatus =
    resultCount > 0 ? 'Product Found' : 'No Product Found';
  const categoryName = cleanSearchKeyword(input.categoryName || '').slice(0, 120);
  const topProductId =
    input.topProductId && Number.isInteger(input.topProductId) && input.topProductId > 0
      ? input.topProductId
      : null;
  const topProductName = cleanSearchKeyword(input.topProductName || '').slice(0, 160);

  if (isSupabaseConfigured() && hasSupabaseServiceRole() && (await isSupabaseSchemaReady())) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      const { error: rpcError } = await admin.rpc('record_geniebazar_search', {
        p_keyword: keyword,
        p_keyword_normalized: keywordNorm,
        p_result_count: resultCount,
        p_status: status,
        p_category_name: categoryName,
        p_top_product_id: topProductId,
        p_top_product_name: topProductName,
      });

      if (!rpcError) return;

      // Graceful fallback to direct table writes if RPC not yet loaded
      const now = new Date().toISOString();
      const { data: existing } = await admin
        .from('search_keywords')
        .select('id, search_count, category_name, top_product_id, top_product_name')
        .eq('keyword_normalized', keywordNorm)
        .maybeSingle();

      if (existing) {
        await admin
          .from('search_keywords')
          .update({
            keyword,
            search_count: Number(existing.search_count || 0) + 1,
            last_result_count: resultCount,
            status,
            category_name: categoryName || String(existing.category_name || ''),
            top_product_id: topProductId ?? (existing.top_product_id ? Number(existing.top_product_id) : null),
            top_product_name: topProductName || String(existing.top_product_name || ''),
            last_searched_at: now,
          })
          .eq('id', existing.id);
      } else {
        await admin.from('search_keywords').insert({
          keyword,
          keyword_normalized: keywordNorm,
          search_count: 1,
          last_result_count: resultCount,
          status,
          category_name: categoryName,
          top_product_id: topProductId,
          top_product_name: topProductName,
          first_searched_at: now,
          last_searched_at: now,
        });
      }

      await admin.from('search_events').insert({
        keyword,
        keyword_normalized: keywordNorm,
        result_count: resultCount,
        status,
        category_name: categoryName,
        top_product_id: topProductId,
        top_product_name: topProductName,
        searched_at: now,
      });
      return;
    }

    // Resilient Supabase store_settings compatibility fallback
    const blob = await readCompatBlob();
    const now = new Date().toISOString();
    const existing = blob.keywords.find((k) => k.keyword_normalized === keywordNorm);
    if (existing) {
      existing.keyword = keyword;
      existing.search_count += 1;
      existing.last_result_count = resultCount;
      existing.status = status;
      if (categoryName) existing.category_name = categoryName;
      if (topProductId) existing.top_product_id = topProductId;
      if (topProductName) existing.top_product_name = topProductName;
      existing.last_searched_at = now;
    } else {
      blob.keywords.push({
        id: blob.nextKeywordId++,
        keyword,
        keyword_normalized: keywordNorm,
        search_count: 1,
        last_result_count: resultCount,
        status,
        category_name: categoryName,
        top_product_id: topProductId,
        top_product_name: topProductName,
        first_searched_at: now,
        last_searched_at: now,
      });
    }
    blob.events.push({
      id: blob.nextEventId++,
      keyword,
      keyword_normalized: keywordNorm,
      result_count: resultCount,
      status,
      category_name: categoryName,
      top_product_id: topProductId,
      top_product_name: topProductName,
      searched_at: now,
    });
    await writeCompatBlob(blob);
    return;
  }

  // Local SQLite fallback
  const db = getDb();
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO search_keywords (
         keyword, keyword_normalized, search_count, last_result_count,
         status, category_name, top_product_id, top_product_name,
         first_searched_at, last_searched_at
       ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(keyword_normalized) DO UPDATE SET
         keyword = excluded.keyword,
         search_count = search_keywords.search_count + 1,
         last_result_count = excluded.last_result_count,
         status = excluded.status,
         category_name = CASE WHEN excluded.category_name != '' THEN excluded.category_name ELSE search_keywords.category_name END,
         top_product_id = COALESCE(excluded.top_product_id, search_keywords.top_product_id),
         top_product_name = CASE WHEN excluded.top_product_name != '' THEN excluded.top_product_name ELSE search_keywords.top_product_name END,
         last_searched_at = excluded.last_searched_at`
    ).run(
      keyword,
      keywordNorm,
      resultCount,
      status,
      categoryName,
      topProductId,
      topProductName,
      now,
      now
    );

    db.prepare(
      `INSERT INTO search_events (
         keyword, keyword_normalized, result_count, status,
         category_name, top_product_id, top_product_name, searched_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      keyword,
      keywordNorm,
      resultCount,
      status,
      categoryName,
      topProductId,
      topProductName,
      now
    );
  });
  tx();
}

export interface SearchAnalyticsFilter {
  from?: string;
  to?: string;
  q?: string;
  status?: string;
}

function parseDateBound(raw: string | undefined, endOfDay: boolean): number | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const iso = endOfDay ? `${raw.trim()}T23:59:59.999Z` : `${raw.trim()}T00:00:00.000Z`;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : null;
}

function buildAnalyticsPayload(
  rawKeywords: SearchKeywordRecord[],
  rawEvents: SearchEventRecord[],
  filter: SearchAnalyticsFilter,
  storageReady: boolean,
  storageMode: AdminSearchAnalyticsPayload['storageMode']
): AdminSearchAnalyticsPayload {
  const fromTs = parseDateBound(filter.from, false);
  const toTs = parseDateBound(filter.to, true);
  const qNorm = normalizeSearchText(filter.q || '');
  const statusFilter =
    filter.status === 'Product Found' || filter.status === 'No Product Found'
      ? filter.status
      : '';

  const filteredEvents = rawEvents
    .filter((ev) => {
      const ts = Date.parse(ev.searched_at);
      if (fromTs !== null && Number.isFinite(ts) && ts < fromTs) return false;
      if (toTs !== null && Number.isFinite(ts) && ts > toTs) return false;
      if (statusFilter && ev.status !== statusFilter) return false;
      if (qNorm) {
        const hay = normalizeSearchText(
          `${ev.keyword} ${ev.category_name} ${ev.top_product_name}`
        );
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    })
    .sort((a, b) => b.searched_at.localeCompare(a.searched_at));

  const useEventDerivedCounts = fromTs !== null || toTs !== null;

  // Build filtered keyword view using real keyword IDs from rawKeywords so delete never hits the wrong row
  const rawKeywordIdByNorm = new Map<string, number>();
  for (const k of rawKeywords) {
    rawKeywordIdByNorm.set(k.keyword_normalized, k.id);
  }
  let keywordsPool: SearchKeywordRecord[];
  if (useEventDerivedCounts) {
    const grouped = new Map<string, SearchKeywordRecord>();
    let missingIdCounter = -1;
    for (const ev of filteredEvents) {
      const prev = grouped.get(ev.keyword_normalized);
      if (!prev) {
        grouped.set(ev.keyword_normalized, {
          id: rawKeywordIdByNorm.get(ev.keyword_normalized) ?? missingIdCounter--,
          keyword: ev.keyword,
          keyword_normalized: ev.keyword_normalized,
          search_count: 1,
          last_result_count: ev.result_count,
          status: ev.status,
          category_name: ev.category_name,
          top_product_id: ev.top_product_id,
          top_product_name: ev.top_product_name,
          first_searched_at: ev.searched_at,
          last_searched_at: ev.searched_at,
        });
      } else {
        prev.search_count += 1;
        if (ev.searched_at > prev.last_searched_at) {
          prev.last_searched_at = ev.searched_at;
          prev.last_result_count = ev.result_count;
          prev.status = ev.status;
          prev.keyword = ev.keyword;
        }
        if (ev.searched_at < prev.first_searched_at) {
          prev.first_searched_at = ev.searched_at;
        }
        if (!prev.category_name && ev.category_name) {
          prev.category_name = ev.category_name;
        }
        if (!prev.top_product_name && ev.top_product_name) {
          prev.top_product_name = ev.top_product_name;
          prev.top_product_id = ev.top_product_id;
        }
      }
    }
    keywordsPool = Array.from(grouped.values());
  } else {
    keywordsPool = rawKeywords.filter((k) => {
      if (statusFilter && k.status !== statusFilter) return false;
      if (qNorm) {
        const hay = normalizeSearchText(
          `${k.keyword} ${k.category_name} ${k.top_product_name}`
        );
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });
  }

  const totalSearches = useEventDerivedCounts
    ? filteredEvents.length
    : keywordsPool.reduce((sum, k) => sum + Number(k.search_count || 0), 0);

  const successfulSearches = useEventDerivedCounts
    ? filteredEvents.filter((e) => e.status === 'Product Found').length
    : keywordsPool
        .filter((k) => k.status === 'Product Found')
        .reduce((sum, k) => sum + Number(k.search_count || 0), 0);

  const noResultSearches = Math.max(0, totalSearches - successfulSearches);
  const uniqueKeywords = keywordsPool.length;
  const successRate =
    totalSearches > 0 ? Math.round((successfulSearches / totalSearches) * 100) : 0;

  const popularKeywords = [...keywordsPool]
    .sort(
      (a, b) =>
        b.search_count - a.search_count ||
        b.last_searched_at.localeCompare(a.last_searched_at)
    )
    .slice(0, 100);

  const noResultKeywords = [...keywordsPool]
    .filter((k) => k.status === 'No Product Found')
    .sort(
      (a, b) =>
        b.search_count - a.search_count ||
        b.last_searched_at.localeCompare(a.last_searched_at)
    )
    .slice(0, 100);

  // Trending Searches: last 7 days frequency ranked (or last 24h tiebreak)
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentMap = new Map<string, { keyword: string; count: number; status: SearchResultStatus; category_name: string; last_searched_at: string }>();
  for (const ev of rawEvents) {
    const ts = Date.parse(ev.searched_at);
    if (!Number.isFinite(ts) || ts < sevenDaysAgoMs) continue;
    const prev = recentMap.get(ev.keyword_normalized);
    if (!prev) {
      recentMap.set(ev.keyword_normalized, {
        keyword: ev.keyword,
        count: 1,
        status: ev.status,
        category_name: ev.category_name,
        last_searched_at: ev.searched_at,
      });
    } else {
      prev.count += 1;
      if (ev.searched_at > prev.last_searched_at) {
        prev.last_searched_at = ev.searched_at;
        prev.status = ev.status;
        if (ev.category_name) prev.category_name = ev.category_name;
      }
    }
  }
  const kwTotalMap = new Map<string, number>();
  for (const k of rawKeywords) {
    kwTotalMap.set(k.keyword_normalized, k.search_count);
  }
  const trendingSearches: SearchAnalyticsTrendingItem[] = Array.from(recentMap.entries())
    .map(([norm, info]) => ({
      keyword: info.keyword,
      keyword_normalized: norm,
      recent_count: info.count,
      total_count: kwTotalMap.get(norm) || info.count,
      status: info.status,
      category_name: info.category_name,
      last_searched_at: info.last_searched_at,
    }))
    .sort((a, b) => b.recent_count - a.recent_count || b.last_searched_at.localeCompare(a.last_searched_at))
    .slice(0, 12);

  // Top Searched Products
  const prodMap = new Map<string, SearchAnalyticsProductStat>();
  for (const k of keywordsPool) {
    if (!k.top_product_name) continue;
    const key = `${k.top_product_id ?? 'x'}:${normalizeSearchText(k.top_product_name)}`;
    const prev = prodMap.get(key);
    if (!prev) {
      prodMap.set(key, {
        product_id: k.top_product_id,
        product_name: k.top_product_name,
        category_name: k.category_name,
        search_count: k.search_count,
      });
    } else {
      prev.search_count += k.search_count;
    }
  }
  const topProducts = Array.from(prodMap.values())
    .sort((a, b) => b.search_count - a.search_count)
    .slice(0, 12);

  // Top Searched Categories
  const catMap = new Map<string, SearchAnalyticsCategoryStat>();
  for (const k of keywordsPool) {
    if (!k.category_name) continue;
    const norm = normalizeSearchText(k.category_name);
    const prev = catMap.get(norm);
    if (!prev) {
      catMap.set(norm, {
        category_name: k.category_name,
        search_count: k.search_count,
        unique_keywords: 1,
      });
    } else {
      prev.search_count += k.search_count;
      prev.unique_keywords += 1;
    }
  }
  const topCategories = Array.from(catMap.values())
    .sort((a, b) => b.search_count - a.search_count)
    .slice(0, 12);

  return {
    storageReady,
    storageMode,
    summary: {
      total_searches: totalSearches,
      successful_searches: successfulSearches,
      no_result_searches: noResultSearches,
      unique_keywords: uniqueKeywords,
      success_rate: successRate,
    },
    popular_keywords: popularKeywords,
    no_result_keywords: noResultKeywords,
    trending_searches: trendingSearches,
    top_products: topProducts,
    top_categories: topCategories,
    events: filteredEvents.slice(0, 300),
  };
}

export async function getAdminSearchAnalytics(
  filter: SearchAnalyticsFilter = {}
): Promise<AdminSearchAnalyticsPayload> {
  if (isSupabaseConfigured() && hasSupabaseServiceRole() && (await isSupabaseSchemaReady())) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      const [kwRes, evRes] = await Promise.all([
        admin
          .from('search_keywords')
          .select('*')
          .order('search_count', { ascending: false })
          .limit(1000),
        admin
          .from('search_events')
          .select('*')
          .order('searched_at', { ascending: false })
          .limit(2000),
      ]);

      if (!kwRes.error && !evRes.error) {
        const keywords: SearchKeywordRecord[] = (kwRes.data || []).map((r) => ({
          id: Number(r.id),
          keyword: String(r.keyword || ''),
          keyword_normalized: String(r.keyword_normalized || ''),
          search_count: Number(r.search_count || 0),
          last_result_count: Number(r.last_result_count || 0),
          status: r.status === 'Product Found' ? 'Product Found' : 'No Product Found',
          category_name: String(r.category_name || ''),
          top_product_id: r.top_product_id ? Number(r.top_product_id) : null,
          top_product_name: String(r.top_product_name || ''),
          first_searched_at: String(r.first_searched_at || ''),
          last_searched_at: String(r.last_searched_at || ''),
        }));

        const events: SearchEventRecord[] = (evRes.data || []).map((r) => ({
          id: Number(r.id),
          keyword: String(r.keyword || ''),
          keyword_normalized: String(r.keyword_normalized || ''),
          result_count: Number(r.result_count || 0),
          status: r.status === 'Product Found' ? 'Product Found' : 'No Product Found',
          category_name: String(r.category_name || ''),
          top_product_id: r.top_product_id ? Number(r.top_product_id) : null,
          top_product_name: String(r.top_product_name || ''),
          searched_at: String(r.searched_at || ''),
        }));

        return buildAnalyticsPayload(keywords, events, filter, true, 'supabase-tables');
      }

      // Reset cached state and gracefully fall through to compatibility storage
      cachedTableState = { ready: false, checkedAt: Date.now() };
    }

    const blob = await readCompatBlob();
    return buildAnalyticsPayload(
      blob.keywords,
      blob.events,
      filter,
      false,
      'supabase-compat'
    );
  }

  const db = getDb();
  const kwRows = db
    .prepare('SELECT * FROM search_keywords ORDER BY search_count DESC LIMIT 1000')
    .all() as Array<Record<string, unknown>>;
  const evRows = db
    .prepare('SELECT * FROM search_events ORDER BY searched_at DESC LIMIT 2000')
    .all() as Array<Record<string, unknown>>;

  const keywords: SearchKeywordRecord[] = kwRows.map((r) => ({
    id: Number(r.id),
    keyword: String(r.keyword || ''),
    keyword_normalized: String(r.keyword_normalized || ''),
    search_count: Number(r.search_count || 0),
    last_result_count: Number(r.last_result_count || 0),
    status: r.status === 'Product Found' ? 'Product Found' : 'No Product Found',
    category_name: String(r.category_name || ''),
    top_product_id: r.top_product_id ? Number(r.top_product_id) : null,
    top_product_name: String(r.top_product_name || ''),
    first_searched_at: String(r.first_searched_at || ''),
    last_searched_at: String(r.last_searched_at || ''),
  }));

  const events: SearchEventRecord[] = evRows.map((r) => ({
    id: Number(r.id),
    keyword: String(r.keyword || ''),
    keyword_normalized: String(r.keyword_normalized || ''),
    result_count: Number(r.result_count || 0),
    status: r.status === 'Product Found' ? 'Product Found' : 'No Product Found',
    category_name: String(r.category_name || ''),
    top_product_id: r.top_product_id ? Number(r.top_product_id) : null,
    top_product_name: String(r.top_product_name || ''),
    searched_at: String(r.searched_at || ''),
  }));

  return buildAnalyticsPayload(keywords, events, filter, true, 'sqlite');
}

export async function deleteSearchKeywordById(id: number): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid search keyword ID.');
  }

  if (isSupabaseConfigured() && hasSupabaseServiceRole() && (await isSupabaseSchemaReady())) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      const { data: row, error: fetchErr } = await admin
        .from('search_keywords')
        .select('keyword_normalized')
        .eq('id', id)
        .maybeSingle();
      if (fetchErr) throw new Error(fetchErr.message || 'Could not locate search keyword.');
      const { error: delKwErr } = await admin.from('search_keywords').delete().eq('id', id);
      if (delKwErr) throw new Error(delKwErr.message || 'Could not delete search keyword.');
      if (row?.keyword_normalized) {
        const { error: delEvErr } = await admin
          .from('search_events')
          .delete()
          .eq('keyword_normalized', row.keyword_normalized);
        if (delEvErr) throw new Error(delEvErr.message || 'Could not delete related search history.');
      }
      return;
    }

    const blob = await readCompatBlob();
    const target = blob.keywords.find((k) => k.id === id);
    blob.keywords = blob.keywords.filter((k) => k.id !== id);
    if (target) {
      blob.events = blob.events.filter(
        (e) => e.keyword_normalized !== target.keyword_normalized
      );
    }
    await writeCompatBlob(blob);
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT keyword_normalized FROM search_keywords WHERE id = ?')
    .get(id) as { keyword_normalized: string } | undefined;
  db.prepare('DELETE FROM search_keywords WHERE id = ?').run(id);
  if (row?.keyword_normalized) {
    db.prepare('DELETE FROM search_events WHERE keyword_normalized = ?').run(
      row.keyword_normalized
    );
  }
}

export async function deleteSearchEventById(id: number): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid search event ID.');
  }

  if (isSupabaseConfigured() && hasSupabaseServiceRole() && (await isSupabaseSchemaReady())) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      await admin.from('search_events').delete().eq('id', id);
      return;
    }
    const blob = await readCompatBlob();
    blob.events = blob.events.filter((e) => e.id !== id);
    await writeCompatBlob(blob);
    return;
  }

  const db = getDb();
  db.prepare('DELETE FROM search_events WHERE id = ?').run(id);
}

export async function clearAllSearchAnalytics(mode: 'all' | 'no-result'): Promise<void> {
  if (isSupabaseConfigured() && hasSupabaseServiceRole() && (await isSupabaseSchemaReady())) {
    if (await hasSupabaseSearchTables()) {
      const admin = getSupabaseAdmin();
      if (mode === 'no-result') {
        const [kErr, eErr] = await Promise.all([
          admin.from('search_keywords').delete().eq('status', 'No Product Found'),
          admin.from('search_events').delete().eq('status', 'No Product Found'),
        ]);
        if (kErr.error || eErr.error) {
          throw new Error(kErr.error?.message || eErr.error?.message || 'Could not clear no-result searches.');
        }
      } else {
        const [eErr, kErr] = await Promise.all([
          admin.from('search_events').delete().gt('id', 0),
          admin.from('search_keywords').delete().gt('id', 0),
        ]);
        if (eErr.error || kErr.error) {
          throw new Error(eErr.error?.message || kErr.error?.message || 'Could not clear search analytics.');
        }
      }
      return;
    }

    const blob = await readCompatBlob();
    if (mode === 'no-result') {
      blob.keywords = blob.keywords.filter((k) => k.status !== 'No Product Found');
      blob.events = blob.events.filter((e) => e.status !== 'No Product Found');
    } else {
      blob.keywords = [];
      blob.events = [];
    }
    await writeCompatBlob(blob);
    return;
  }

  const db = getDb();
  if (mode === 'no-result') {
    db.prepare("DELETE FROM search_keywords WHERE status = 'No Product Found'").run();
    db.prepare("DELETE FROM search_events WHERE status = 'No Product Found'").run();
  } else {
    db.prepare('DELETE FROM search_events').run();
    db.prepare('DELETE FROM search_keywords').run();
  }
}

/**
 * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) before RFC-4180 quoting.
 */
function safeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildSearchAnalyticsCsv(payload: AdminSearchAnalyticsPayload): string {
  const header = [
    'Search Keyword',
    'Frequency',
    'Result Count',
    'Status',
    'Related Category',
    'Top Matched Product',
    'First Searched At',
    'Last Searched At',
  ].map(safeCsvCell).join(',');

  const lines = payload.popular_keywords.map((k) =>
    [
      k.keyword,
      k.search_count,
      k.last_result_count,
      k.status,
      k.category_name,
      k.top_product_name,
      k.first_searched_at,
      k.last_searched_at,
    ]
      .map(safeCsvCell)
      .join(',')
  );

  return [header, ...lines].join('\r\n');
}
