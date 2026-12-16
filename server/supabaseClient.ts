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

export function isSupabaseConfigured(): boolean {
  const { url, anonKey, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && (serviceRoleKey || anonKey));
}

export function hasSupabaseServiceRole(): boolean {
  const { url, serviceRoleKey } = getSupabaseEnv();
  return Boolean(url && serviceRoleKey);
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

export async function isSupabaseSchemaReady(force = false): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  if (schemaReadyCached) return true;

  const now = Date.now();
  if (!force && now - lastSchemaCheckAt < 5000) {
    return false;
  }
  lastSchemaCheckAt = now;

  try {
    if (hasSupabaseServiceRole()) {
      const admin = getSupabaseAdmin();
      const results = await Promise.all([
        admin.from('store_settings').select('key').limit(1),
        admin.from('categories').select('id').limit(1),
        admin.from('banners').select('id').limit(1),
        admin.from('products').select('id').limit(1),
        admin.from('orders').select('id').limit(1),
        admin.from('admins').select('id').limit(1),
      ]);
      const allOk = results.every(
        (r) => !r.error && r.status >= 200 && r.status < 300
      );
      if (allOk) {
        schemaReadyCached = true;
        return true;
      }
      return false;
    }

    const reader = getSupabaseReader();
    const results = await Promise.all([
      reader.from('store_settings').select('key').limit(1),
      reader.from('categories').select('id').limit(1),
      reader.from('banners').select('id').limit(1),
      reader.from('products').select('id').limit(1),
    ]);
    const allOk = results.every(
      (r) => !r.error && r.status >= 200 && r.status < 300
    );
    if (allOk) {
      schemaReadyCached = true;
      return true;
    }
  } catch {
    // Schema not executed in Supabase Dashboard yet
  }
  return false;
}

