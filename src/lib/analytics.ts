import type { PublicAnalyticsSummary } from '../types.ts';

const VISITOR_KEY = 'geniebazar_visitor_id_v1';
const SESSION_KEY = 'geniebazar_session_id_v1';

function createRandomToken(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const next = createRandomToken('v');
    window.localStorage.setItem(VISITOR_KEY, next);
    return next;
  } catch {
    return createRandomToken('v');
  }
}

export function getSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const next = createRandomToken('s');
    window.sessionStorage.setItem(SESSION_KEY, next);
    return next;
  } catch {
    return createRandomToken('s');
  }
}

export function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export async function postHeartbeat(params: {
  currentView: string;
  currentGame?: string;
  isOnline?: boolean;
}): Promise<PublicAnalyticsSummary | null> {
  try {
    const res = await fetch('/api/analytics/heartbeat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitor_id: getVisitorId(),
        session_id: getSessionId(),
        current_view: params.currentView,
        current_game: params.currentGame || '',
        device_type: getDeviceType(),
        is_online: params.isOnline !== false,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { summary?: PublicAnalyticsSummary };
    return data.summary || null;
  } catch {
    return null;
  }
}

export function sendOfflineBeacon(currentView: string, currentGame = ''): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') {
      return;
    }
    const payload = JSON.stringify({
      visitor_id: getVisitorId(),
      session_id: getSessionId(),
      current_view: currentView,
      current_game: currentGame,
      device_type: getDeviceType(),
      is_online: false,
    });
    navigator.sendBeacon(
      '/api/analytics/heartbeat',
      new Blob([payload], { type: 'application/json' })
    );
  } catch {
    // ignore beacon errors
  }
}

export async function postPageView(
  viewName: string,
  pathDetail = ''
): Promise<PublicAnalyticsSummary | null> {
  try {
    const res = await fetch('/api/analytics/pageview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitor_id: getVisitorId(),
        session_id: getSessionId(),
        view_name: viewName,
        path_detail: pathDetail,
        device_type: getDeviceType(),
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { summary?: PublicAnalyticsSummary };
    return data.summary || null;
  } catch {
    return null;
  }
}

export async function postGamePlay(params: {
  gameId: string;
  score: number;
  durationSeconds: number;
  completed: boolean;
}): Promise<PublicAnalyticsSummary | null> {
  try {
    const res = await fetch('/api/analytics/gameplay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitor_id: getVisitorId(),
        session_id: getSessionId(),
        game_id: params.gameId,
        score: Math.max(0, Math.floor(params.score)),
        duration_seconds: Math.max(0, Math.floor(params.durationSeconds)),
        completed: params.completed,
        device_type: getDeviceType(),
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { summary?: PublicAnalyticsSummary };
    return data.summary || null;
  } catch {
    return null;
  }
}
