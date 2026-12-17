import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedAnonClient: SupabaseClient | null = null;

export function getSupabaseEnv(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
} {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');

  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const serviceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();

  return { url, anonKey, serviceRoleKey };
}

function detectSupabaseKeyRole(key: string): string {
  if (!key) return 'missing';
  if (key.startsWith('sb_publishable_')) return 'publishable';
  if (key.startsWith('sb_secret_')) return 'secret';
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(
        Buffer.from(parts[1], 'base64url').toString('utf8')
      ) as { role?: string };
      if (payload?.role) return String(payload.role);
    } catch {
      // ignore malformed jwt
    }
  }
  return 'unknown';
}

export function isServiceRoleKeyMismatched(): boolean {
  const { serviceRoleKey } = getSupabaseEnv();
  if (!serviceRoleKey) return false;
  const role = detectSupabaseKeyRole(serviceRoleKey);
  return role === 'anon' || role === 'publishable';
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && (serviceRoleKey || anonKey));
}

export function hasSupabaseServiceRole(): boolean {
  const { url, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && serviceRoleKey && !isServiceRoleKeyMismatched());
}

export function getSupabaseAnon(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) return null;
  if (!cachedAnonClient) {
    cachedAnonClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedAnonClient;
}

export function getSupabaseAdmin(): SupabaseClient {
  const { url, serviceRoleKey } = getSupabaseEnv();
  if (!url || !serviceRoleKey) {
    throw new Error(
      'Supabase server credentials (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) are required for database writes.'
    );
  }
  if (isServiceRoleKeyMismatched()) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is currently set to an anon/publishable key. Replace it with your Supabase Secret / service_role key from Project Settings → API.'
    );
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedAdminClient;
}

export function getSupabaseReader(): SupabaseClient {
  if (hasSupabaseServiceRole()) {
    return getSupabaseAdmin();
  }
  const anon = getSupabaseAnon();
  if (!anon) {
    throw new Error(
      'Supabase configuration is missing (SUPABASE_URL and SUPABASE_ANON_KEY).'
    );
  }
  return anon;
}

let schemaReadyCached = false;
let lastSchemaCheckAt = 0;
let lastSchemaDiagnostic = '';

export function getLastSchemaDiagnostic(): string {
  return lastSchemaDiagnostic;
}

export async function isSupabaseSchemaReady(force = false): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  if (schemaReadyCached) return true;

  const now = Date.now();
  if (!force && now - lastSchemaCheckAt < 5000) {
    return false;
  }
  lastSchemaCheckAt = now;

  if (isServiceRoleKeyMismatched()) {
    lastSchemaDiagnostic =
      'SUPABASE_SERVICE_ROLE_KEY is set to a Publishable/Anon key instead of the Secret/service_role key.';
    return false;
  }

  try {
    if (hasSupabaseServiceRole()) {
      const admin = getSupabaseAdmin();
      const tables = [
        { name: 'store_settings', col: 'key' },
        { name: 'categories', col: 'id' },
        { name: 'banners', col: 'id' },
        { name: 'products', col: 'id' },
        { name: 'orders', col: 'id' },
        { name: 'admins', col: 'id' },
      ] as const;

      const results = await Promise.all(
        tables.map((t) => admin.from(t.name).select(t.col).limit(1))
      );
      const failures = results
        .map((r, i) =>
          r.error || r.status < 200 || r.status >= 300
            ? `${tables[i].name}: ${r.error?.message || `HTTP ${r.status}`}`
            : null
        )
        .filter((x): x is string => Boolean(x));

      if (failures.length === 0) {
        schemaReadyCached = true;
        lastSchemaDiagnostic = '';
        return true;
      }
      lastSchemaDiagnostic = failures[0];
      return false;
    }

    const reader = getSupabaseReader();
    const tables = [
      { name: 'store_settings', col: 'key' },
      { name: 'categories', col: 'id' },
      { name: 'banners', col: 'id' },
      { name: 'products', col: 'id' },
    ] as const;
    const results = await Promise.all(
      tables.map((t) => reader.from(t.name).select(t.col).limit(1))
    );
    const failures = results
      .map((r, i) =>
        r.error || r.status < 200 || r.status >= 300
          ? `${tables[i].name}: ${r.error?.message || `HTTP ${r.status}`}`
          : null
      )
      .filter((x): x is string => Boolean(x));

    if (failures.length === 0) {
      schemaReadyCached = true;
      lastSchemaDiagnostic = '';
      return true;
    }
    lastSchemaDiagnostic = failures[0];
  } catch (err) {
    lastSchemaDiagnostic =
      err instanceof Error ? err.message : 'Unable to reach Supabase.';
  }
  return false;
}

