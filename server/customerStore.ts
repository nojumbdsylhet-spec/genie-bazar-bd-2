import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type {
  CustomerAccountStatus,
  NewsletterSubscriber,
  NewsletterSubscriptionStatus,
  OrderRecord,
  Product,
  ProductEmailLogEntry,
  ProductNotificationSummary,
  RegisteredCustomer,
} from '../src/types.ts';
import { hashSecret, timingSafeTextEqual, verifySecret } from './auth.ts';
import * as dataStore from './dataStore.ts';
import * as localDb from './db.ts';
import {
  getEmailServiceStatus,
  sendCustomerPasswordResetEmail,
  sendCustomerVerificationEmail,
  sendProductLaunchEmail,
} from './emailService.ts';
import {
  getSupabaseAdmin,
  getSupabaseAnon,
  hasSupabaseServiceRole,
} from './supabaseClient.ts';
import * as supa from './supabaseStore.ts';

export const CUSTOMER_COOKIE_NAME = 'gb_customer_session';
const CUSTOMER_SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

const RUNTIME_CUSTOMER_SECRET = crypto.randomBytes(32).toString('hex');

const FALLBACK_KEYS = {
  customers: '_gb_reg_customers_v1',
  subscribers: '_gb_newsletter_subs_v1',
  emailLogs: '_gb_product_email_logs_v1',
} as const;

interface StoredCustomerInternal extends RegisteredCustomer {
  password_hash?: string;
  verify_token_hash?: string;
  verify_expires_at?: string | null;
  reset_token_hash?: string;
  reset_expires_at?: string | null;
}

interface StoredSubscriberInternal extends NewsletterSubscriber {
  email_normalized: string;
  unsubscribe_token: string;
}

export interface CustomerAuthRequest extends Request {
  customer?: RegisteredCustomer;
}

function getCustomerSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) {
    return crypto
      .createHmac('sha256', 'genie-bazar-customer-session-v1')
      .update(serviceKey)
      .digest('hex');
  }
  return RUNTIME_CUSTOMER_SECRET;
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function randomTokenHex(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmailAddress(raw: string): string | null {
  const email = normalizeEmail(raw);
  if (!email || email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return null;
  }
  return email;
}

export function validateCustomerPassword(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

interface CustomerSessionPayload {
  cid: number;
  uid: string | null;
  email: string;
  exp: number;
}

function signCustomerToken(payload: CustomerSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getCustomerSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyCustomerToken(token: string): CustomerSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getCustomerSessionSecret())
    .update(encoded)
    .digest('base64url');
  if (!timingSafeTextEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as CustomerSessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.email || typeof parsed.cid !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (proto.includes('https')) return true;
  if (process.env.VERCEL) return true;
  const appUrl = String(process.env.APP_URL || '').toLowerCase();
  if (appUrl.startsWith('https://')) return true;
  const origin = String(req.headers.origin || '').toLowerCase();
  return origin.startsWith('https://');
}

export function setCustomerSessionCookie(
  req: Request,
  res: Response,
  customer: RegisteredCustomer
): void {
  const token = signCustomerToken({
    cid: customer.id,
    uid: customer.auth_user_id,
    email: customer.email.toLowerCase(),
    exp: Date.now() + CUSTOMER_SESSION_TTL_MS,
  });
  const secure = isHttpsRequest(req);
  const maxAgeSec = Math.floor(CUSTOMER_SESSION_TTL_MS / 1000);
  const attrs = [
    `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    // Keep cookie unpartitioned so OAuth popup callbacks share the same cookie jar as the iframe
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearCustomerSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  const attrs = [
    `${CUSTOMER_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function readCustomerCookieToken(req: Request): CustomerSessionPayload | null {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[CUSTOMER_COOKIE_NAME];
  if (!raw) return null;
  return verifyCustomerToken(raw);
}

export function verifyCookieCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const origin = req.headers.origin;
  if (origin) {
    const allowedOrigins = new Set<string>();
    const envAppUrl = String(process.env.APP_URL || '').trim();
    if (envAppUrl) {
      try {
        allowedOrigins.add(new URL(envAppUrl).origin.toLowerCase());
      } catch {
        // ignore invalid APP_URL
      }
    }
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    if (host) {
      allowedOrigins.add(`${proto}://${host}`.toLowerCase());
      allowedOrigins.add(`https://${host}`.toLowerCase());
      allowedOrigins.add(`http://${host}`.toLowerCase());
    }
    try {
      const originNormalized = new URL(origin).origin.toLowerCase();
      if (!allowedOrigins.has(originNormalized)) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  return req.headers['x-requested-with'] === 'XMLHttpRequest';
}

// ================= STORAGE DETECTION & MIGRATION HELPERS =================

let customerTablesCheckedAt = 0;
let customerTablesAvailable = false;

export async function hasNormalizedCustomerTables(force = false): Promise<boolean> {
  if (!(await dataStore.canUseSupabase()) || !hasSupabaseServiceRole()) return false;
  const now = Date.now();
  if (!force && now - customerTablesCheckedAt < 10000) {
    return customerTablesAvailable;
  }
  customerTablesCheckedAt = now;
  try {
    const admin = getSupabaseAdmin();
    const [r1, r2, r3] = await Promise.all([
      admin.from('registered_customers').select('id').limit(1),
      admin.from('newsletter_subscribers').select('id').limit(1),
      admin.from('product_email_logs').select('id').limit(1),
    ]);
    customerTablesAvailable = !r1.error && !r2.error && !r3.error;
  } catch {
    customerTablesAvailable = false;
  }
  return customerTablesAvailable;
}

async function readSupabaseSettingJson<T>(key: string, fallback: T): Promise<T> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('store_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error || !data?.value) return fallback;
  try {
    return JSON.parse(String(data.value)) as T;
  } catch {
    return fallback;
  }
}

async function writeSupabaseSettingJson(key: string, value: unknown): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error } = await admin.from('store_settings').upsert(
    {
      key,
      value: JSON.stringify(value),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) {
    throw new Error(error.message || 'Unable to persist customer data.');
  }
}

function stripSensitiveCustomer(c: StoredCustomerInternal): RegisteredCustomer {
  return {
    id: Number(c.id),
    auth_user_id: c.auth_user_id ? String(c.auth_user_id) : null,
    full_name: String(c.full_name || ''),
    email: String(c.email || ''),
    phone: String(c.phone || ''),
    delivery_address: String(c.delivery_address || ''),
    email_verified: Boolean(c.email_verified),
    account_status: (c.account_status || 'Unverified') as CustomerAccountStatus,
    verified_at: c.verified_at ? String(c.verified_at) : null,
    last_login_at: c.last_login_at ? String(c.last_login_at) : null,
    created_at: String(c.created_at || ''),
    updated_at: String(c.updated_at || ''),
  };
}

function stripPublicSubscriber(s: StoredSubscriberInternal): NewsletterSubscriber {
  return {
    id: Number(s.id),
    customer_id: s.customer_id === null || s.customer_id === undefined ? null : Number(s.customer_id),
    auth_user_id: s.auth_user_id ? String(s.auth_user_id) : null,
    email: String(s.email || ''),
    subscriber_name: String(s.subscriber_name || ''),
    status: (s.status || 'Pending') as NewsletterSubscriptionStatus,
    verification_status: Boolean(s.verification_status),
    subscribed_at: s.subscribed_at ? String(s.subscribed_at) : null,
    unsubscribed_at: s.unsubscribed_at ? String(s.unsubscribed_at) : null,
    created_at: String(s.created_at || ''),
    updated_at: String(s.updated_at || ''),
  };
}

// Keep fallback secrets map (token hashes) in store_settings when native SQL columns aren't created yet
async function readFallbackCustomers(): Promise<StoredCustomerInternal[]> {
  return readSupabaseSettingJson<StoredCustomerInternal[]>(FALLBACK_KEYS.customers, []);
}
async function writeFallbackCustomers(rows: StoredCustomerInternal[]): Promise<void> {
  await writeSupabaseSettingJson(FALLBACK_KEYS.customers, rows);
}
async function readFallbackSubscribers(): Promise<StoredSubscriberInternal[]> {
  return readSupabaseSettingJson<StoredSubscriberInternal[]>(FALLBACK_KEYS.subscribers, []);
}
async function writeFallbackSubscribers(rows: StoredSubscriberInternal[]): Promise<void> {
  await writeSupabaseSettingJson(FALLBACK_KEYS.subscribers, rows);
}
async function readFallbackEmailLogs(): Promise<ProductEmailLogEntry[]> {
  return readSupabaseSettingJson<ProductEmailLogEntry[]>(FALLBACK_KEYS.emailLogs, []);
}
async function writeFallbackEmailLogs(rows: ProductEmailLogEntry[]): Promise<void> {
  await writeSupabaseSettingJson(FALLBACK_KEYS.emailLogs, rows.slice(0, 500));
}

// Also store transient verification / reset token hashes safely in store_settings for Supabase mode
interface TokenMetaEntry {
  email_normalized: string;
  verify_token_hash?: string;
  verify_expires_at?: string | null;
  reset_token_hash?: string;
  reset_expires_at?: string | null;
}

const TOKEN_META_KEY = '_gb_customer_token_meta_v1';

async function upsertTokenMeta(
  emailNorm: string,
  patch: Partial<TokenMetaEntry>
): Promise<void> {
  const map = await readSupabaseSettingJson<Record<string, TokenMetaEntry>>(TOKEN_META_KEY, {});
  const cur = map[emailNorm] || { email_normalized: emailNorm };
  map[emailNorm] = { ...cur, ...patch, email_normalized: emailNorm };
  await writeSupabaseSettingJson(TOKEN_META_KEY, map);
}

async function getTokenMetaByVerifyHash(tokenHash: string): Promise<TokenMetaEntry | null> {
  const map = await readSupabaseSettingJson<Record<string, TokenMetaEntry>>(TOKEN_META_KEY, {});
  for (const entry of Object.values(map)) {
    if (entry.verify_token_hash && timingSafeTextEqual(entry.verify_token_hash, tokenHash)) {
      return entry;
    }
  }
  return null;
}

async function getTokenMetaByResetHash(tokenHash: string): Promise<TokenMetaEntry | null> {
  const map = await readSupabaseSettingJson<Record<string, TokenMetaEntry>>(TOKEN_META_KEY, {});
  for (const entry of Object.values(map)) {
    if (entry.reset_token_hash && timingSafeTextEqual(entry.reset_token_hash, tokenHash)) {
      return entry;
    }
  }
  return null;
}

// ================= CORE DATA ACCESS (PostgreSQL / Supabase Fallback / SQLite) =================

async function findCustomerByEmail(emailNorm: string): Promise<StoredCustomerInternal | null> {
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data } = await admin
      .from('registered_customers')
      .select('*')
      .eq('email_normalized', emailNorm)
      .maybeSingle();
    return data ? (data as StoredCustomerInternal) : null;
  }

  if (await dataStore.canUseSupabase()) {
    const list = await readFallbackCustomers();
    return list.find((c) => c.email.toLowerCase() === emailNorm) || null;
  }

  const row = localDb
    .getDb()
    .prepare('SELECT * FROM registered_customers WHERE email_normalized = ?')
    .get(emailNorm) as Record<string, unknown> | undefined;
  return row
    ? {
        id: Number(row.id),
        auth_user_id: row.auth_user_id ? String(row.auth_user_id) : null,
        full_name: String(row.full_name),
        email: String(row.email),
        phone: String(row.phone || ''),
        delivery_address: String(row.delivery_address || ''),
        email_verified: Boolean(row.email_verified),
        account_status: String(row.account_status) as CustomerAccountStatus,
        verified_at: row.verified_at ? String(row.verified_at) : null,
        last_login_at: row.last_login_at ? String(row.last_login_at) : null,
        created_at: String(row.created_at),
        updated_at: String(row.updated_at),
        password_hash: String(row.password_hash || ''),
        verify_token_hash: String(row.verify_token_hash || ''),
        verify_expires_at: row.verify_expires_at ? String(row.verify_expires_at) : null,
        reset_token_hash: String(row.reset_token_hash || ''),
        reset_expires_at: row.reset_expires_at ? String(row.reset_expires_at) : null,
      }
    : null;
}

async function findCustomerById(id: number): Promise<StoredCustomerInternal | null> {
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data } = await admin
      .from('registered_customers')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    return data ? (data as StoredCustomerInternal) : null;
  }

  if (await dataStore.canUseSupabase()) {
    const list = await readFallbackCustomers();
    return list.find((c) => c.id === id) || null;
  }

  const row = localDb
    .getDb()
    .prepare('SELECT * FROM registered_customers WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  return row ? findCustomerByEmail(String(row.email_normalized)) : null;
}

async function upsertCustomerRecord(input: {
  auth_user_id: string | null;
  full_name: string;
  email: string;
  email_verified: boolean;
  account_status: CustomerAccountStatus;
  verified_at?: string | null;
  last_login_at?: string | null;
  phone?: string;
  delivery_address?: string;
  password_hash?: string;
}): Promise<RegisteredCustomer> {
  const emailNorm = normalizeEmail(input.email);
  const now = new Date().toISOString();

  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const existing = await findCustomerByEmail(emailNorm);
    if (existing) {
      const { data, error } = await admin
        .from('registered_customers')
        .update({
          auth_user_id: input.auth_user_id ?? existing.auth_user_id,
          full_name: input.full_name || existing.full_name,
          email: emailNorm,
          email_normalized: emailNorm,
          email_verified: input.email_verified,
          account_status: input.account_status,
          verified_at: input.verified_at !== undefined ? input.verified_at : existing.verified_at,
          last_login_at:
            input.last_login_at !== undefined ? input.last_login_at : existing.last_login_at,
          phone: input.phone !== undefined ? input.phone : existing.phone,
          delivery_address:
            input.delivery_address !== undefined
              ? input.delivery_address
              : existing.delivery_address,
          updated_at: now,
        })
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return stripSensitiveCustomer(data as StoredCustomerInternal);
    }

    const { data, error } = await admin
      .from('registered_customers')
      .insert({
        auth_user_id: input.auth_user_id,
        full_name: input.full_name,
        email: emailNorm,
        email_normalized: emailNorm,
        phone: input.phone || '',
        delivery_address: input.delivery_address || '',
        email_verified: input.email_verified,
        account_status: input.account_status,
        verified_at: input.verified_at ?? null,
        last_login_at: input.last_login_at ?? null,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return stripSensitiveCustomer(data as StoredCustomerInternal);
  }

  if (await dataStore.canUseSupabase()) {
    const list = await readFallbackCustomers();
    const idx = list.findIndex((c) => c.email.toLowerCase() === emailNorm);
    if (idx >= 0) {
      const existing = list[idx];
      const updated: StoredCustomerInternal = {
        ...existing,
        auth_user_id: input.auth_user_id ?? existing.auth_user_id,
        full_name: input.full_name || existing.full_name,
        email: emailNorm,
        email_verified: input.email_verified,
        account_status: input.account_status,
        verified_at: input.verified_at !== undefined ? input.verified_at : existing.verified_at,
        last_login_at:
          input.last_login_at !== undefined ? input.last_login_at : existing.last_login_at,
        phone: input.phone !== undefined ? input.phone : existing.phone,
        delivery_address:
          input.delivery_address !== undefined
            ? input.delivery_address
            : existing.delivery_address,
        updated_at: now,
      };
      list[idx] = updated;
      await writeFallbackCustomers(list);
      return stripSensitiveCustomer(updated);
    }

    const maxId = list.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
    const created: StoredCustomerInternal = {
      id: maxId + 1,
      auth_user_id: input.auth_user_id,
      full_name: input.full_name,
      email: emailNorm,
      phone: input.phone || '',
      delivery_address: input.delivery_address || '',
      email_verified: input.email_verified,
      account_status: input.account_status,
      verified_at: input.verified_at ?? null,
      last_login_at: input.last_login_at ?? null,
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    await writeFallbackCustomers(list);
    return stripSensitiveCustomer(created);
  }

  // SQLite
  const existing = await findCustomerByEmail(emailNorm);
  const database = localDb.getDb();
  if (existing) {
    database
      .prepare(
        `UPDATE registered_customers
         SET auth_user_id = ?, full_name = ?, email_verified = ?, account_status = ?,
             verified_at = ?, last_login_at = ?, phone = ?, delivery_address = ?,
             password_hash = COALESCE(NULLIF(?, ''), password_hash), updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.auth_user_id ?? existing.auth_user_id,
        input.full_name || existing.full_name,
        input.email_verified ? 1 : 0,
        input.account_status,
        input.verified_at !== undefined ? input.verified_at : existing.verified_at,
        input.last_login_at !== undefined ? input.last_login_at : existing.last_login_at,
        input.phone !== undefined ? input.phone : existing.phone,
        input.delivery_address !== undefined
          ? input.delivery_address
          : existing.delivery_address,
        input.password_hash || '',
        now,
        existing.id
      );
    await localDb.persistDbAfterWrite();
    return stripSensitiveCustomer((await findCustomerById(existing.id))!);
  }

  const res = database
    .prepare(
      `INSERT INTO registered_customers
       (auth_user_id, full_name, email, email_normalized, password_hash, phone, delivery_address,
        email_verified, account_status, verified_at, last_login_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.auth_user_id,
      input.full_name,
      emailNorm,
      emailNorm,
      input.password_hash || '',
      input.phone || '',
      input.delivery_address || '',
      input.email_verified ? 1 : 0,
      input.account_status,
      input.verified_at ?? null,
      input.last_login_at ?? null,
      now,
      now
    );
  await localDb.persistDbAfterWrite();
  return stripSensitiveCustomer((await findCustomerById(Number(res.lastInsertRowid)))!);
}

async function getSubscriberByEmail(emailNorm: string): Promise<StoredSubscriberInternal | null> {
  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data } = await admin
      .from('newsletter_subscribers')
      .select('*')
      .eq('email_normalized', emailNorm)
      .maybeSingle();
    return data ? (data as StoredSubscriberInternal) : null;
  }

  if (await dataStore.canUseSupabase()) {
    const list = await readFallbackSubscribers();
    return list.find((s) => s.email_normalized === emailNorm || s.email.toLowerCase() === emailNorm) || null;
  }

  const row = localDb
    .getDb()
    .prepare('SELECT * FROM newsletter_subscribers WHERE email_normalized = ?')
    .get(emailNorm) as Record<string, unknown> | undefined;
  return row
    ? {
        id: Number(row.id),
        customer_id: row.customer_id === null ? null : Number(row.customer_id),
        auth_user_id: row.auth_user_id ? String(row.auth_user_id) : null,
        email: String(row.email),
        email_normalized: String(row.email_normalized),
        subscriber_name: String(row.subscriber_name || ''),
        status: String(row.status) as NewsletterSubscriptionStatus,
        verification_status: Boolean(row.verification_status),
        unsubscribe_token: String(row.unsubscribe_token),
        subscribed_at: row.subscribed_at ? String(row.subscribed_at) : null,
        unsubscribed_at: row.unsubscribed_at ? String(row.unsubscribed_at) : null,
        created_at: String(row.created_at),
        updated_at: String(row.updated_at),
      }
    : null;
}

async function ensureActiveSubscriberForVerifiedCustomer(
  customer: RegisteredCustomer,
  preserveUnsubscribed = true
): Promise<NewsletterSubscriber> {
  const emailNorm = normalizeEmail(customer.email);
  const now = new Date().toISOString();
  const existing = await getSubscriberByEmail(emailNorm);

  const nextStatus: NewsletterSubscriptionStatus =
    preserveUnsubscribed && existing?.status === 'Unsubscribed' ? 'Unsubscribed' : 'Active';
  const nextSubscribedAt = existing?.subscribed_at || now;
  const nextUnsubscribedAt = nextStatus === 'Unsubscribed' ? existing?.unsubscribed_at || now : null;
  const unsubToken = existing?.unsubscribe_token || randomTokenHex(24);

  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    if (existing) {
      const { data, error } = await admin
        .from('newsletter_subscribers')
        .update({
          customer_id: customer.id,
          auth_user_id: customer.auth_user_id,
          subscriber_name: customer.full_name,
          status: nextStatus,
          verification_status: true,
          subscribed_at: nextSubscribedAt,
          unsubscribed_at: nextUnsubscribedAt,
          updated_at: now,
        })
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return stripPublicSubscriber(data as StoredSubscriberInternal);
    }

    const { data, error } = await admin
      .from('newsletter_subscribers')
      .insert({
        customer_id: customer.id,
        auth_user_id: customer.auth_user_id,
        email: emailNorm,
        email_normalized: emailNorm,
        subscriber_name: customer.full_name,
        status: 'Active',
        verification_status: true,
        unsubscribe_token: unsubToken,
        subscribed_at: now,
        unsubscribed_at: null,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return stripPublicSubscriber(data as StoredSubscriberInternal);
  }

  if (await dataStore.canUseSupabase()) {
    const list = await readFallbackSubscribers();
    const idx = list.findIndex((s) => s.email_normalized === emailNorm || s.email.toLowerCase() === emailNorm);
    if (idx >= 0) {
      const updated: StoredSubscriberInternal = {
        ...list[idx],
        customer_id: customer.id,
        auth_user_id: customer.auth_user_id,
        subscriber_name: customer.full_name,
        status: nextStatus,
        verification_status: true,
        subscribed_at: nextSubscribedAt,
        unsubscribed_at: nextUnsubscribedAt,
        updated_at: now,
      };
      list[idx] = updated;
      await writeFallbackSubscribers(list);
      return stripPublicSubscriber(updated);
    }

    const maxId = list.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0);
    const created: StoredSubscriberInternal = {
      id: maxId + 1,
      customer_id: customer.id,
      auth_user_id: customer.auth_user_id,
      email: emailNorm,
      email_normalized: emailNorm,
      subscriber_name: customer.full_name,
      status: 'Active',
      verification_status: true,
      unsubscribe_token: unsubToken,
      subscribed_at: now,
      unsubscribed_at: null,
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    await writeFallbackSubscribers(list);
    return stripPublicSubscriber(created);
  }

  const database = localDb.getDb();
  if (existing) {
    database
      .prepare(
        `UPDATE newsletter_subscribers
         SET customer_id = ?, auth_user_id = ?, subscriber_name = ?, status = ?,
             verification_status = 1, subscribed_at = ?, unsubscribed_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        customer.id,
        customer.auth_user_id,
        customer.full_name,
        nextStatus,
        nextSubscribedAt,
        nextUnsubscribedAt,
        now,
        existing.id
      );
    await localDb.persistDbAfterWrite();
    return stripPublicSubscriber((await getSubscriberByEmail(emailNorm))!);
  }

  database
    .prepare(
      `INSERT INTO newsletter_subscribers
       (customer_id, auth_user_id, email, email_normalized, subscriber_name, status,
        verification_status, unsubscribe_token, subscribed_at, unsubscribed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Active', 1, ?, ?, NULL, ?, ?)`
    )
    .run(
      customer.id,
      customer.auth_user_id,
      emailNorm,
      emailNorm,
      customer.full_name,
      unsubToken,
      now,
      now,
      now
    );
  await localDb.persistDbAfterWrite();
  return stripPublicSubscriber((await getSubscriberByEmail(emailNorm))!);
}

// ================= PUBLIC CUSTOMER REGISTRATION, VERIFICATION, LOGIN, RESET =================

export async function registerPublicCustomer(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  appUrl: string;
}): Promise<{
  customer: RegisteredCustomer;
  subscriber: NewsletterSubscriber;
  autoLoggedIn: boolean;
  verificationSent: boolean;
  provider: string;
  message: string;
}> {
  const fullName = input.fullName.trim();
  if (fullName.length < 2) {
    throw new Error('Please enter your full name (at least 2 characters).');
  }
  const emailNorm = validateEmailAddress(input.email);
  if (!emailNorm) {
    throw new Error('Please enter a valid email address.');
  }
  const pwErr = validateCustomerPassword(input.password);
  if (pwErr) {
    throw new Error(pwErr);
  }
  if (input.password !== input.confirmPassword) {
    throw new Error('Password and Confirm Password do not match.');
  }

  // Strictly block duplicate accounts for the same email
  const existingCustomer = await findCustomerByEmail(emailNorm);
  if (existingCustomer) {
    throw new Error('An account with this email already exists. Please sign in or use Forgot Password.');
  }

  const now = new Date().toISOString();
  const usingSupabase = await dataStore.canUseSupabase();
  const emailStatus = getEmailServiceStatus();
  let authUserId: string | null = null;
  let verificationSent = false;
  let provider: string = emailStatus.provider;

  if (usingSupabase) {
    const admin = hasSupabaseServiceRole() ? getSupabaseAdmin() : null;
    const anon = getSupabaseAnon();

    if (admin) {
      const { data: createdAuth, error: createErr } = await admin.auth.admin.createUser({
        email: emailNorm,
        password: input.password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role: 'customer' },
      });
      if (createErr) {
        if (/already|registered|exists/i.test(createErr.message)) {
          throw new Error('An account with this email already exists. Please sign in instead.');
        }
        throw new Error(createErr.message || 'Unable to register customer account.');
      }
      authUserId = createdAuth?.user?.id || null;
    } else if (anon) {
      const { data: signUpData, error: signUpErr } = await anon.auth.signUp({
        email: emailNorm,
        password: input.password,
        options: {
          data: { full_name: fullName, role: 'customer' },
        },
      });
      if (signUpErr) {
        if (/already|registered|exists/i.test(signUpErr.message)) {
          throw new Error('An account with this email already exists. Please sign in instead.');
        }
        throw new Error(signUpErr.message || 'Unable to register customer account.');
      }
      if (
        signUpData?.user &&
        Array.isArray(signUpData.user.identities) &&
        signUpData.user.identities.length === 0
      ) {
        throw new Error('An account with this email already exists. Please sign in instead.');
      }
      authUserId = signUpData?.user?.id || null;
    } else {
      throw new Error('Supabase Authentication is not configured on the server.');
    }

    const customer = await upsertCustomerRecord({
      auth_user_id: authUserId,
      full_name: fullName,
      email: emailNorm,
      email_verified: true,
      account_status: 'Active',
      verified_at: now,
      last_login_at: now,
    });
    const subscriber = await ensureActiveSubscriberForVerifiedCustomer(customer, true);

    if (emailStatus.configured) {
      try {
        const settings = await dataStore.getPublicSettings();
        const accountUrl = `${input.appUrl.replace(/\/+$/, '')}/?view=account`;
        const sendRes = await sendCustomerVerificationEmail({
          email: emailNorm,
          fullName,
          verifyUrl: accountUrl,
          siteName: settings.site_name,
        });
        verificationSent = sendRes.ok;
        provider = sendRes.provider;
      } catch {
        // Welcome notification is best-effort and never blocks sign-up auto-login
      }
    }

    return {
      customer,
      subscriber,
      autoLoggedIn: true,
      verificationSent,
      provider,
      message:
        'Account created and signed in automatically! Your session will stay active until you sign out.',
    };
  }

  // SQLite fallback mode — immediate Active status + auto-login + Active newsletter
  const customer = await upsertCustomerRecord({
    auth_user_id: null,
    full_name: fullName,
    email: emailNorm,
    email_verified: true,
    account_status: 'Active',
    verified_at: now,
    last_login_at: now,
    password_hash: hashSecret(input.password),
  });
  const subscriber = await ensureActiveSubscriberForVerifiedCustomer(customer, true);

  if (emailStatus.configured) {
    try {
      const settings = await dataStore.getPublicSettings();
      const accountUrl = `${input.appUrl.replace(/\/+$/, '')}/?view=account`;
      const sendRes = await sendCustomerVerificationEmail({
        email: emailNorm,
        fullName,
        verifyUrl: accountUrl,
        siteName: settings.site_name,
      });
      verificationSent = sendRes.ok;
      provider = sendRes.provider;
    } catch {
      // ignore non-critical email failure
    }
  }

  return {
    customer,
    subscriber,
    autoLoggedIn: true,
    verificationSent,
    provider,
    message:
      'Account created and signed in automatically! Your session will stay active until you sign out.',
  };
}

export async function resendCustomerVerification(
  rawEmail: string,
  appUrl: string
): Promise<{ sent: boolean; provider: string; message: string }> {
  const emailNorm = validateEmailAddress(rawEmail);
  if (!emailNorm) {
    throw new Error('Please enter a valid email address.');
  }

  const customer = await findCustomerByEmail(emailNorm);
  if (!customer) {
    // Generic message avoids account enumeration
    return {
      sent: true,
      provider: 'supabase-auth',
      message: 'If an unverified account exists for this email, a fresh verification email has been sent.',
    };
  }
  if (customer.email_verified && customer.account_status === 'Active') {
    throw new Error('This email address is already verified. You can sign in now.');
  }

  const rawVerifyToken = randomTokenHex(24);
  const verifyTokenHash = sha256Hex(rawVerifyToken);
  const verifyExpiresAt = new Date(Date.now() + VERIFY_TOKEN_TTL_MS).toISOString();
  const verifyUrl = `${appUrl.replace(/\/+$/, '')}/?view=account&verify_token=${encodeURIComponent(
    rawVerifyToken
  )}`;
  const emailStatus = getEmailServiceStatus();
  const settings = await dataStore.getPublicSettings();

  if (await dataStore.canUseSupabase()) {
    await upsertTokenMeta(emailNorm, {
      verify_token_hash: verifyTokenHash,
      verify_expires_at: verifyExpiresAt,
    });

    if (emailStatus.configured) {
      const sendRes = await sendCustomerVerificationEmail({
        email: emailNorm,
        fullName: customer.full_name,
        verifyUrl,
        siteName: settings.site_name,
      });
      return {
        sent: sendRes.ok,
        provider: sendRes.provider,
        message: sendRes.ok
          ? 'Verification email resent! Check your inbox and spam folder.'
          : sendRes.error || 'Unable to send verification email right now.',
      };
    }

    const anon = getSupabaseAnon();
    if (anon) {
      const { error } = await anon.auth.resend({
        type: 'signup',
        email: emailNorm,
        options: {
          emailRedirectTo: `${appUrl.replace(/\/+$/, '')}/?view=account&auth_action=verify`,
        },
      });
      if (error) {
        throw new Error(error.message || 'Unable to resend verification email.');
      }
      return {
        sent: true,
        provider: 'supabase-auth',
        message: 'Verification email resent via Supabase Auth! Check your inbox.',
      };
    }
  } else {
    localDb
      .getDb()
      .prepare('UPDATE registered_customers SET verify_token_hash = ?, verify_expires_at = ? WHERE id = ?')
      .run(verifyTokenHash, verifyExpiresAt, customer.id);
    await localDb.persistDbAfterWrite();

    if (emailStatus.configured) {
      const sendRes = await sendCustomerVerificationEmail({
        email: emailNorm,
        fullName: customer.full_name,
        verifyUrl,
        siteName: settings.site_name,
      });
      return {
        sent: sendRes.ok,
        provider: sendRes.provider,
        message: sendRes.ok ? 'Verification email resent!' : sendRes.error || 'Send failed.',
      };
    }
  }

  return {
    sent: false,
    provider: 'none',
    message: 'Email provider is not configured on this server yet.',
  };
}

export async function verifyCustomerEmail(input: {
  verifyToken?: string;
  tokenHash?: string;
  type?: string;
  accessToken?: string;
  code?: string;
}): Promise<{ customer: RegisteredCustomer; subscriber: NewsletterSubscriber }> {
  const now = new Date().toISOString();
  const usingSupabase = await dataStore.canUseSupabase();
  let verifiedEmail = '';
  let verifiedAuthUserId: string | null = null;
  let fallbackName = 'Customer';

  if (usingSupabase) {
    const admin = hasSupabaseServiceRole() ? getSupabaseAdmin() : null;
    const anon = getSupabaseAnon();

    if (input.verifyToken?.trim()) {
      const tokenHash = sha256Hex(input.verifyToken.trim());
      const meta = await getTokenMetaByVerifyHash(tokenHash);
      if (!meta || (meta.verify_expires_at && new Date(meta.verify_expires_at).getTime() < Date.now())) {
        throw new Error('Verification link is invalid or has expired. Please request a new one.');
      }
      verifiedEmail = meta.email_normalized;
      const cust = await findCustomerByEmail(verifiedEmail);
      if (!cust) {
        throw new Error('Customer account not found.');
      }
      verifiedAuthUserId = cust.auth_user_id;
      fallbackName = cust.full_name;
      if (admin && verifiedAuthUserId) {
        await admin.auth.admin.updateUserById(verifiedAuthUserId, { email_confirm: true });
      }
      await upsertTokenMeta(verifiedEmail, { verify_token_hash: '', verify_expires_at: null });
    } else if (input.tokenHash?.trim() && anon) {
      const otpType = input.type === 'email' ? 'email' : 'signup';
      const { data, error } = await anon.auth.verifyOtp({
        token_hash: input.tokenHash.trim(),
        type: otpType,
      });
      if (error || !data?.user?.email) {
        throw new Error(error?.message || 'Invalid or expired Supabase verification link.');
      }
      verifiedEmail = normalizeEmail(data.user.email);
      verifiedAuthUserId = data.user.id;
      fallbackName = String(data.user.user_metadata?.full_name || verifiedEmail.split('@')[0]);
    } else if (input.code?.trim() && anon) {
      const { data, error } = await anon.auth.exchangeCodeForSession(input.code.trim());
      if (error || !data?.user?.email) {
        throw new Error(error?.message || 'Invalid or expired verification code.');
      }
      verifiedEmail = normalizeEmail(data.user.email);
      verifiedAuthUserId = data.user.id;
      fallbackName = String(data.user.user_metadata?.full_name || verifiedEmail.split('@')[0]);
    } else if (input.accessToken?.trim()) {
      const reader = admin || anon;
      if (!reader) throw new Error('Supabase Auth unavailable.');
      const { data, error } = await reader.auth.getUser(input.accessToken.trim());
      if (error || !data?.user?.email) {
        throw new Error(error?.message || 'Verification session is invalid or expired.');
      }
      if (!data.user.email_confirmed_at) {
        throw new Error('Email confirmation is not completed yet.');
      }
      verifiedEmail = normalizeEmail(data.user.email);
      verifiedAuthUserId = data.user.id;
      fallbackName = String(data.user.user_metadata?.full_name || verifiedEmail.split('@')[0]);
    } else {
      throw new Error('Missing verification token.');
    }
  } else {
    // SQLite verification
    if (!input.verifyToken?.trim()) {
      throw new Error('Missing verification token.');
    }
    const tokenHash = sha256Hex(input.verifyToken.trim());
    const row = localDb
      .getDb()
      .prepare('SELECT * FROM registered_customers WHERE verify_token_hash = ?')
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row) {
      throw new Error('Verification link is invalid or already used.');
    }
    if (row.verify_expires_at && new Date(String(row.verify_expires_at)).getTime() < Date.now()) {
      throw new Error('Verification link has expired. Please request a new one.');
    }
    verifiedEmail = String(row.email_normalized);
    fallbackName = String(row.full_name || 'Customer');
    localDb
      .getDb()
      .prepare("UPDATE registered_customers SET verify_token_hash = '', verify_expires_at = NULL WHERE id = ?")
      .run(Number(row.id));
    await localDb.persistDbAfterWrite();
  }

  const existing = await findCustomerByEmail(verifiedEmail);
  const activeCustomer = await upsertCustomerRecord({
    auth_user_id: verifiedAuthUserId || existing?.auth_user_id || null,
    full_name: existing?.full_name || fallbackName,
    email: verifiedEmail,
    email_verified: true,
    account_status: existing?.account_status === 'Suspended' ? 'Suspended' : 'Active',
    verified_at: existing?.verified_at || now,
    last_login_at: now,
  });

  if (activeCustomer.account_status === 'Suspended') {
    throw new Error('This account has been suspended. Contact support for assistance.');
  }

  // AUTOMATICALLY create / activate Newsletter Subscriber record right upon Email Verification
  const subscriber = await ensureActiveSubscriberForVerifiedCustomer(activeCustomer, true);
  return { customer: activeCustomer, subscriber };
}

export async function loginCustomer(input: {
  email: string;
  password: string;
}): Promise<{ customer: RegisteredCustomer; subscriber: NewsletterSubscriber }> {
  const emailNorm = validateEmailAddress(input.email);
  if (!emailNorm || !input.password) {
    throw new Error('Please enter a valid email address and password.');
  }

  const now = new Date().toISOString();
  const usingSupabase = await dataStore.canUseSupabase();
  let authUserId: string | null = null;
  let supabaseConfirmedAt: string | null = null;
  let metaFullName = '';

  if (usingSupabase) {
    const anon = getSupabaseAnon();
    if (!anon) {
      throw new Error('Supabase Authentication is not configured.');
    }

    const { data: authData, error: authErr } = await anon.auth.signInWithPassword({
      email: emailNorm,
      password: input.password,
    });

    if (authErr || !authData?.user) {
      if (authErr && /email not confirmed/i.test(authErr.message)) {
        const err = new Error('Please verify your email address before signing in.');
        (err as Error & { code?: string; status?: number }).code = 'EMAIL_NOT_VERIFIED';
        (err as Error & { code?: string; status?: number }).status = 403;
        throw err;
      }
      throw new Error('Invalid email or password.');
    }

    authUserId = authData.user.id;
    supabaseConfirmedAt = authData.user.email_confirmed_at || null;
    metaFullName = String(authData.user.user_metadata?.full_name || emailNorm.split('@')[0]);

    let customer = await findCustomerByEmail(emailNorm);
    if (!customer) {
      customer = {
        id: 0,
        auth_user_id: authUserId,
        full_name: metaFullName,
        email: emailNorm,
        phone: '',
        delivery_address: '',
        email_verified: Boolean(supabaseConfirmedAt),
        account_status: supabaseConfirmedAt ? 'Active' : 'Unverified',
        verified_at: supabaseConfirmedAt,
        last_login_at: now,
        created_at: now,
        updated_at: now,
      };
    }

    if (customer.account_status === 'Suspended') {
      const err = new Error('Your account has been suspended. Please contact support.');
      (err as Error & { status?: number }).status = 403;
      throw err;
    }

    const updated = await upsertCustomerRecord({
      auth_user_id: authUserId,
      full_name: customer.full_name || metaFullName,
      email: emailNorm,
      email_verified: true,
      account_status: 'Active',
      verified_at: customer.verified_at || supabaseConfirmedAt || now,
      last_login_at: now,
    });
    const subscriber = await ensureActiveSubscriberForVerifiedCustomer(updated, true);
    return { customer: updated, subscriber };
  }

  // SQLite local fallback
  const customer = await findCustomerByEmail(emailNorm);
  if (!customer || !customer.password_hash || !verifySecret(input.password, customer.password_hash)) {
    throw new Error('Invalid email or password.');
  }
  if (customer.account_status === 'Suspended') {
    const err = new Error('Your account has been suspended.');
    (err as Error & { status?: number }).status = 403;
    throw err;
  }

  const updated = await upsertCustomerRecord({
    auth_user_id: customer.auth_user_id,
    full_name: customer.full_name,
    email: emailNorm,
    email_verified: true,
    account_status: 'Active',
    verified_at: customer.verified_at || now,
    last_login_at: now,
  });
  const subscriber = await ensureActiveSubscriberForVerifiedCustomer(updated, true);
  return { customer: updated, subscriber };
}

export async function loginOrCreateOAuthCustomer(input: {
  provider: 'google' | 'facebook';
  providerUserId: string;
  email: string;
  fullName: string;
  emailVerified?: boolean;
}): Promise<{ customer: RegisteredCustomer; subscriber: NewsletterSubscriber }> {
  const emailNorm = validateEmailAddress(input.email);
  if (!emailNorm) {
    throw new Error('Your social account did not provide a valid email address.');
  }

  const now = new Date().toISOString();
  const cleanName =
    String(input.fullName || '').trim().slice(0, 120) || emailNorm.split('@')[0];

  const existing = await findCustomerByEmail(emailNorm);
  if (existing && existing.account_status === 'Suspended') {
    const err = new Error('Your account has been suspended. Please contact support.');
    (err as Error & { status?: number }).status = 403;
    throw err;
  }

  let authUserId: string | null = existing?.auth_user_id || null;
  if (!authUserId && (await dataStore.canUseSupabase()) && hasSupabaseServiceRole()) {
    const admin = getSupabaseAdmin();
    try {
      const { data: created } = await admin.auth.admin.createUser({
        email: emailNorm,
        email_confirm: true,
        password: randomTokenHex(24) + 'Aa1!',
        user_metadata: {
          full_name: cleanName,
          role: 'customer',
          oauth_provider: input.provider,
          oauth_provider_id: input.providerUserId,
        },
      });
      if (created?.user?.id) {
        authUserId = created.user.id;
      }
    } catch {
      // Ignore if auth user already exists in auth.users
    }
  }

  const customer = await upsertCustomerRecord({
    auth_user_id: authUserId,
    full_name: existing?.full_name || cleanName,
    email: emailNorm,
    phone: existing?.phone,
    delivery_address: existing?.delivery_address,
    email_verified: true,
    account_status: 'Active',
    verified_at: existing?.verified_at || now,
    last_login_at: now,
  });

  const subscriber = await ensureActiveSubscriberForVerifiedCustomer(customer, true);
  return { customer, subscriber };
}

export async function startCustomerPasswordReset(
  rawEmail: string,
  appUrl: string
): Promise<{ sent: boolean; provider: string; message: string }> {
  const emailNorm = validateEmailAddress(rawEmail);
  if (!emailNorm) {
    throw new Error('Please enter a valid email address.');
  }

  const genericMessage =
    'If an account exists for this email address, a password reset link has been sent.';
  const customer = await findCustomerByEmail(emailNorm);
  if (!customer) {
    return { sent: true, provider: 'none', message: genericMessage };
  }

  const rawResetToken = randomTokenHex(24);
  const resetTokenHash = sha256Hex(rawResetToken);
  const resetExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString();
  const resetUrl = `${appUrl.replace(/\/+$/, '')}/?view=account&reset_token=${encodeURIComponent(
    rawResetToken
  )}`;
  const emailStatus = getEmailServiceStatus();
  const settings = await dataStore.getPublicSettings();

  if (await dataStore.canUseSupabase()) {
    await upsertTokenMeta(emailNorm, {
      reset_token_hash: resetTokenHash,
      reset_expires_at: resetExpiresAt,
    });

    if (emailStatus.configured) {
      const sendRes = await sendCustomerPasswordResetEmail({
        email: emailNorm,
        fullName: customer.full_name,
        resetUrl,
        siteName: settings.site_name,
      });
      return { sent: sendRes.ok, provider: sendRes.provider, message: genericMessage };
    }

    const anon = getSupabaseAnon();
    if (anon) {
      await anon.auth.resetPasswordForEmail(emailNorm, {
        redirectTo: `${appUrl.replace(/\/+$/, '')}/?view=account&auth_action=reset`,
      });
      return { sent: true, provider: 'supabase-auth', message: genericMessage };
    }
  } else {
    localDb
      .getDb()
      .prepare('UPDATE registered_customers SET reset_token_hash = ?, reset_expires_at = ? WHERE id = ?')
      .run(resetTokenHash, resetExpiresAt, customer.id);
    await localDb.persistDbAfterWrite();

    if (emailStatus.configured) {
      const sendRes = await sendCustomerPasswordResetEmail({
        email: emailNorm,
        fullName: customer.full_name,
        resetUrl,
        siteName: settings.site_name,
      });
      return { sent: sendRes.ok, provider: sendRes.provider, message: genericMessage };
    }
  }

  return { sent: false, provider: 'none', message: genericMessage };
}

export async function completeCustomerPasswordReset(input: {
  resetToken?: string;
  tokenHash?: string;
  accessToken?: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  const pwErr = validateCustomerPassword(input.newPassword);
  if (pwErr) throw new Error(pwErr);
  if (input.newPassword !== input.confirmPassword) {
    throw new Error('Password and Confirm Password do not match.');
  }

  const usingSupabase = await dataStore.canUseSupabase();
  if (usingSupabase) {
    const admin = hasSupabaseServiceRole() ? getSupabaseAdmin() : null;
    const anon = getSupabaseAnon();

    if (input.resetToken?.trim()) {
      const tokenHash = sha256Hex(input.resetToken.trim());
      const meta = await getTokenMetaByResetHash(tokenHash);
      if (!meta || (meta.reset_expires_at && new Date(meta.reset_expires_at).getTime() < Date.now())) {
        throw new Error('Password reset link is invalid or has expired.');
      }
      const customer = await findCustomerByEmail(meta.email_normalized);
      if (!customer || !customer.auth_user_id || !admin) {
        throw new Error('Unable to reset password for this account.');
      }
      const { error } = await admin.auth.admin.updateUserById(customer.auth_user_id, {
        password: input.newPassword,
      });
      if (error) throw new Error(error.message);
      await upsertTokenMeta(meta.email_normalized, { reset_token_hash: '', reset_expires_at: null });
      return;
    }

    if (input.tokenHash?.trim() && anon && admin) {
      const { data, error } = await anon.auth.verifyOtp({
        token_hash: input.tokenHash.trim(),
        type: 'recovery',
      });
      if (error || !data?.user?.id) {
        throw new Error(error?.message || 'Recovery link is invalid or has expired.');
      }
      const upd = await admin.auth.admin.updateUserById(data.user.id, {
        password: input.newPassword,
      });
      if (upd.error) throw new Error(upd.error.message);
      return;
    }

    if (input.accessToken?.trim() && admin) {
      const { data, error } = await admin.auth.getUser(input.accessToken.trim());
      if (error || !data?.user?.id) {
        throw new Error('Recovery session is invalid or has expired.');
      }
      const upd = await admin.auth.admin.updateUserById(data.user.id, {
        password: input.newPassword,
      });
      if (upd.error) throw new Error(upd.error.message);
      return;
    }

    throw new Error('Missing password reset token.');
  }

  // SQLite
  if (!input.resetToken?.trim()) {
    throw new Error('Missing password reset token.');
  }
  const tokenHash = sha256Hex(input.resetToken.trim());
  const row = localDb
    .getDb()
    .prepare('SELECT id, reset_expires_at FROM registered_customers WHERE reset_token_hash = ?')
    .get(tokenHash) as { id: number; reset_expires_at: string | null } | undefined;
  if (!row) {
    throw new Error('Password reset link is invalid or already used.');
  }
  if (row.reset_expires_at && new Date(row.reset_expires_at).getTime() < Date.now()) {
    throw new Error('Password reset link has expired.');
  }
  localDb
    .getDb()
    .prepare(
      "UPDATE registered_customers SET password_hash = ?, reset_token_hash = '', reset_expires_at = NULL, updated_at = ? WHERE id = ?"
    )
    .run(hashSecret(input.newPassword), new Date().toISOString(), row.id);
  await localDb.persistDbAfterWrite();
}

// ================= AUTHENTICATED CUSTOMER PROFILE, ORDERS & NEWSLETTER =================

export async function requireCustomer(
  req: CustomerAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!verifyCookieCsrf(req)) {
    res.status(403).json({ error: 'Cross-site request validation failed.' });
    return;
  }

  const payload = readCustomerCookieToken(req);
  if (!payload) {
    res.status(401).json({ error: 'Customer sign in required.' });
    return;
  }

  try {
    const customer = await findCustomerByEmail(payload.email);
    if (!customer || !customer.email_verified || customer.account_status !== 'Active') {
      clearCustomerSessionCookie(req, res);
      res.status(401).json({ error: 'Customer session is no longer active.' });
      return;
    }
    req.customer = stripSensitiveCustomer(customer);
    next();
  } catch (err) {
    next(err);
  }
}

export async function getAuthenticatedCustomerState(
  req: Request
): Promise<{ customer: RegisteredCustomer; subscriber: NewsletterSubscriber | null } | null> {
  const payload = readCustomerCookieToken(req);
  if (!payload) return null;
  const raw = await findCustomerByEmail(payload.email);
  if (!raw || !raw.email_verified || raw.account_status !== 'Active') {
    return null;
  }
  const customer = stripSensitiveCustomer(raw);
  const sub = await getSubscriberByEmail(customer.email.toLowerCase());
  return {
    customer,
    subscriber: sub ? stripPublicSubscriber(sub) : null,
  };
}

export async function updateCustomerProfile(
  customerId: number,
  emailNorm: string,
  updates: { full_name: string; phone: string; delivery_address: string }
): Promise<{ customer: RegisteredCustomer; subscriber: NewsletterSubscriber | null }> {
  const existing = await findCustomerByEmail(emailNorm);
  if (!existing || existing.id !== customerId) {
    throw new Error('Customer account not found.');
  }

  const updated = await upsertCustomerRecord({
    auth_user_id: existing.auth_user_id,
    full_name: updates.full_name.trim() || existing.full_name,
    email: existing.email,
    email_verified: existing.email_verified,
    account_status: existing.account_status,
    phone: updates.phone.trim(),
    delivery_address: updates.delivery_address.trim(),
  });

  // Sync subscriber name cleanly
  const sub = await getSubscriberByEmail(emailNorm);
  if (sub) {
    if (await hasNormalizedCustomerTables()) {
      await getSupabaseAdmin()
        .from('newsletter_subscribers')
        .update({ subscriber_name: updated.full_name, updated_at: new Date().toISOString() })
        .eq('id', sub.id);
    } else if (await dataStore.canUseSupabase()) {
      const list = await readFallbackSubscribers();
      const idx = list.findIndex((s) => s.id === sub.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], subscriber_name: updated.full_name, updated_at: new Date().toISOString() };
        await writeFallbackSubscribers(list);
      }
    } else {
      localDb
        .getDb()
        .prepare('UPDATE newsletter_subscribers SET subscriber_name = ?, updated_at = ? WHERE id = ?')
        .run(updated.full_name, new Date().toISOString(), sub.id);
      await localDb.persistDbAfterWrite();
    }
  }

  const freshSub = await getSubscriberByEmail(emailNorm);
  return {
    customer: updated,
    subscriber: freshSub ? stripPublicSubscriber(freshSub) : null,
  };
}

export async function linkOrderToCustomer(
  orderId: number,
  customer: RegisteredCustomer
): Promise<void> {
  const emailNorm = normalizeEmail(customer.email);
  try {
    if (await dataStore.canUseSupabase()) {
      const admin = getSupabaseAdmin();
      // Only update columns if registered_customers tables/columns exist; otherwise mirror mapping safely
      if (await hasNormalizedCustomerTables()) {
        await admin
          .from('orders')
          .update({
            registered_customer_id: customer.id,
            customer_email: emailNorm,
          })
          .eq('id', orderId);
      } else {
        const orderLinks = await readSupabaseSettingJson<Record<string, string>>(
          '_gb_order_customer_emails_v1',
          {}
        );
        orderLinks[String(orderId)] = emailNorm;
        await writeSupabaseSettingJson('_gb_order_customer_emails_v1', orderLinks);
      }
      return;
    }

    localDb
      .getDb()
      .prepare('UPDATE orders SET registered_customer_id = ?, customer_email = ? WHERE id = ?')
      .run(customer.id, emailNorm, orderId);
    await localDb.persistDbAfterWrite();
  } catch (err) {
    console.warn('[OrderCustomerLink] Non-fatal link warning:', err);
  }
}

export async function listOrdersForCustomer(customer: RegisteredCustomer): Promise<OrderRecord[]> {
  const emailNorm = normalizeEmail(customer.email);
  const phoneNorm = localDb.normalizePhone(customer.phone || '');

  if (await dataStore.canUseSupabase()) {
    const admin = getSupabaseAdmin();
    const allOrders = await supa.listAllOrders();
    const matchedIds = new Set<number>();

    if (await hasNormalizedCustomerTables()) {
      const { data: rows } = await admin
        .from('orders')
        .select('id, registered_customer_id, customer_email, customer_phone_normalized');
      for (const r of rows || []) {
        if (
          Number(r.registered_customer_id) === customer.id ||
          String(r.customer_email || '').toLowerCase() === emailNorm ||
          (phoneNorm.length >= 6 && String(r.customer_phone_normalized || '') === phoneNorm)
        ) {
          matchedIds.add(Number(r.id));
        }
      }
    } else {
      const orderLinks = await readSupabaseSettingJson<Record<string, string>>(
        '_gb_order_customer_emails_v1',
        {}
      );
      for (const o of allOrders) {
        if (
          orderLinks[String(o.id)] === emailNorm ||
          (phoneNorm.length >= 6 && localDb.normalizePhone(o.customer_phone) === phoneNorm)
        ) {
          matchedIds.add(o.id);
        }
      }
    }

    return allOrders.filter((o) => matchedIds.has(o.id));
  }

  const allLocal = localDb.listAllOrders();
  const rows = localDb
    .getDb()
    .prepare(
      `SELECT id FROM orders
       WHERE registered_customer_id = ?
          OR LOWER(customer_email) = ?
          OR (? <> '' AND customer_phone_normalized = ?)`
    )
    .all(customer.id, emailNorm, phoneNorm.length >= 6 ? phoneNorm : '', phoneNorm) as Array<{ id: number }>;
  const idSet = new Set(rows.map((r) => Number(r.id)));
  return allLocal.filter((o) => idSet.has(o.id));
}

// ================= NEWSLETTER UNSUBSCRIBE & RESUBSCRIBE =================

export async function unsubscribeByToken(
  token: string
): Promise<{ ok: boolean; email?: string; unsubscribedAt?: string; message: string }> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new Error('Missing unsubscribe token.');
  }
  const now = new Date().toISOString();

  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data: sub, error } = await admin
      .from('newsletter_subscribers')
      .select('*')
      .eq('unsubscribe_token', cleanToken)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!sub) {
      throw new Error('Unsubscribe link is invalid or expired.');
    }
    const { error: updErr } = await admin
      .from('newsletter_subscribers')
      .update({
        status: 'Unsubscribed',
        unsubscribed_at: sub.unsubscribed_at || now,
        updated_at: now,
      })
      .eq('id', sub.id);
    if (updErr) throw new Error(updErr.message);

    return {
      ok: true,
      email: String(sub.email),
      unsubscribedAt: String(sub.unsubscribed_at || now),
      message: 'You have been unsubscribed from product & offer emails. Your GENIE BAZAR customer account and orders remain active.',
    };
  }

  if (await dataStore.canUseSupabase()) {
    const list = await readFallbackSubscribers();
    const idx = list.findIndex((s) => timingSafeTextEqual(s.unsubscribe_token, cleanToken));
    if (idx < 0) {
      throw new Error('Unsubscribe link is invalid or expired.');
    }
    const existing = list[idx];
    const unsubAt = existing.unsubscribed_at || now;
    list[idx] = {
      ...existing,
      status: 'Unsubscribed',
      unsubscribed_at: unsubAt,
      updated_at: now,
    };
    await writeFallbackSubscribers(list);
    return {
      ok: true,
      email: existing.email,
      unsubscribedAt: unsubAt,
      message: 'You have been unsubscribed from product & offer emails. Your GENIE BAZAR customer account and orders remain active.',
    };
  }

  const database = localDb.getDb();
  const row = database
    .prepare('SELECT id, email, unsubscribed_at FROM newsletter_subscribers WHERE unsubscribe_token = ?')
    .get(cleanToken) as { id: number; email: string; unsubscribed_at: string | null } | undefined;
  if (!row) {
    throw new Error('Unsubscribe link is invalid or expired.');
  }
  const unsubAt = row.unsubscribed_at || now;
  database
    .prepare("UPDATE newsletter_subscribers SET status = 'Unsubscribed', unsubscribed_at = ?, updated_at = ? WHERE id = ?")
    .run(unsubAt, now, row.id);
  await localDb.persistDbAfterWrite();
  return {
    ok: true,
    email: row.email,
    unsubscribedAt: unsubAt,
    message: 'You have been unsubscribed from product & offer emails. Your GENIE BAZAR customer account and orders remain active.',
  };
}

export async function updateOwnNewsletterStatus(
  customer: RegisteredCustomer,
  subscribe: boolean
): Promise<NewsletterSubscriber> {
  const emailNorm = normalizeEmail(customer.email);
  const now = new Date().toISOString();
  const existing = await getSubscriberByEmail(emailNorm);

  if (!existing) {
    const created = await ensureActiveSubscriberForVerifiedCustomer(customer, false);
    if (subscribe) return created;
  }

  const targetStatus: NewsletterSubscriptionStatus = subscribe ? 'Active' : 'Unsubscribed';
  const subscribedAt = subscribe ? existing?.subscribed_at || now : existing?.subscribed_at || now;
  const unsubscribedAt = subscribe ? null : now;

  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from('newsletter_subscribers')
      .update({
        status: targetStatus,
        subscribed_at: subscribedAt,
        unsubscribed_at: unsubscribedAt,
        updated_at: now,
      })
      .eq('email_normalized', emailNorm)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return stripPublicSubscriber(data as StoredSubscriberInternal);
  }

  if (await dataStore.canUseSupabase()) {
    const list = await readFallbackSubscribers();
    const idx = list.findIndex((s) => s.email_normalized === emailNorm);
    if (idx < 0) throw new Error('Subscriber record not found.');
    list[idx] = {
      ...list[idx],
      status: targetStatus,
      subscribed_at: subscribedAt,
      unsubscribed_at: unsubscribedAt,
      updated_at: now,
    };
    await writeFallbackSubscribers(list);
    return stripPublicSubscriber(list[idx]);
  }

  localDb
    .getDb()
    .prepare(
      'UPDATE newsletter_subscribers SET status = ?, subscribed_at = ?, unsubscribed_at = ?, updated_at = ? WHERE email_normalized = ?'
    )
    .run(targetStatus, subscribedAt, unsubscribedAt, now, emailNorm);
  await localDb.persistDbAfterWrite();
  return stripPublicSubscriber((await getSubscriberByEmail(emailNorm))!);
}

export async function subscribePublicNewsletterEmail(rawEmail: string): Promise<{
  ok: true;
  alreadySubscribed: boolean;
  subscriber: NewsletterSubscriber;
  message: string;
}> {
  const emailNorm = validateEmailAddress(rawEmail);
  if (!emailNorm) {
    throw new Error('অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা দিন।');
  }

  const now = new Date().toISOString();
  const existing = await getSubscriberByEmail(emailNorm);

  if (existing && existing.status === 'Active') {
    return {
      ok: true,
      alreadySubscribed: true,
      subscriber: stripPublicSubscriber(existing),
      message: 'এই ইমেইলটি ইতিমধ্যেই সাবস্ক্রাইব করা আছে! আপনি GENIE BAZAR-এর সব আপডেট পাবেন।',
    };
  }

  const unsubToken = existing?.unsubscribe_token || randomTokenHex(24);
  const subscriberName =
    existing?.subscriber_name || emailNorm.split('@')[0].slice(0, 60);

  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    if (existing) {
      const { data, error } = await admin
        .from('newsletter_subscribers')
        .update({
          status: 'Active',
          verification_status: true,
          subscribed_at: existing.subscribed_at || now,
          unsubscribed_at: null,
          updated_at: now,
        })
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return {
        ok: true,
        alreadySubscribed: false,
        subscriber: stripPublicSubscriber(data as StoredSubscriberInternal),
        message: 'ধন্যবাদ! আপনি সফলভাবে সাবস্ক্রাইব করেছেন। GENIE BAZAR-এর সব আপডেট পেয়ে যাবেন।',
      };
    }

    const { data, error } = await admin
      .from('newsletter_subscribers')
      .insert({
        customer_id: null,
        auth_user_id: null,
        email: emailNorm,
        email_normalized: emailNorm,
        subscriber_name: subscriberName,
        status: 'Active',
        verification_status: true,
        unsubscribe_token: unsubToken,
        subscribed_at: now,
        unsubscribed_at: null,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return {
      ok: true,
      alreadySubscribed: false,
      subscriber: stripPublicSubscriber(data as StoredSubscriberInternal),
      message: 'ধন্যবাদ! আপনি সফলভাবে সাবস্ক্রাইব করেছেন। GENIE BAZAR-এর সব আপডেট পেয়ে যাবেন।',
    };
  }

  if (await dataStore.canUseSupabase()) {
    const list = await readFallbackSubscribers();
    const idx = list.findIndex(
      (s) => s.email_normalized === emailNorm || s.email.toLowerCase() === emailNorm
    );
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        status: 'Active',
        verification_status: true,
        subscribed_at: list[idx].subscribed_at || now,
        unsubscribed_at: null,
        updated_at: now,
      };
      await writeFallbackSubscribers(list);
      return {
        ok: true,
        alreadySubscribed: false,
        subscriber: stripPublicSubscriber(list[idx]),
        message: 'ধন্যবাদ! আপনি সফলভাবে সাবস্ক্রাইব করেছেন। GENIE BAZAR-এর সব আপডেট পেয়ে যাবেন।',
      };
    }
    const maxId = list.reduce((m, s) => Math.max(m, Number(s.id) || 0), 0);
    const created: StoredSubscriberInternal = {
      id: maxId + 1,
      customer_id: null,
      auth_user_id: null,
      email: emailNorm,
      email_normalized: emailNorm,
      subscriber_name: subscriberName,
      status: 'Active',
      verification_status: true,
      unsubscribe_token: unsubToken,
      subscribed_at: now,
      unsubscribed_at: null,
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    await writeFallbackSubscribers(list);
    return {
      ok: true,
      alreadySubscribed: false,
      subscriber: stripPublicSubscriber(created),
      message: 'ধন্যবাদ! আপনি সফলভাবে সাবস্ক্রাইব করেছেন। GENIE BAZAR-এর সব আপডেট পেয়ে যাবেন।',
    };
  }

  const database = localDb.getDb();
  if (existing) {
    database
      .prepare(
        `UPDATE newsletter_subscribers
         SET status = 'Active', verification_status = 1, subscribed_at = ?, unsubscribed_at = NULL, updated_at = ?
         WHERE id = ?`
      )
      .run(existing.subscribed_at || now, now, existing.id);
  } else {
    database
      .prepare(
        `INSERT INTO newsletter_subscribers
         (customer_id, auth_user_id, email, email_normalized, subscriber_name, status,
          verification_status, unsubscribe_token, subscribed_at, unsubscribed_at, created_at, updated_at)
         VALUES (NULL, NULL, ?, ?, ?, 'Active', 1, ?, ?, NULL, ?, ?)`
      )
      .run(emailNorm, emailNorm, subscriberName, unsubToken, now, now, now);
  }
  await localDb.persistDbAfterWrite();
  return {
    ok: true,
    alreadySubscribed: false,
    subscriber: stripPublicSubscriber((await getSubscriberByEmail(emailNorm))!),
    message: 'ধন্যবাদ! আপনি সফলভাবে সাবস্ক্রাইব করেছেন। GENIE BAZAR-এর সব আপডেট পেয়ে যাবেন।',
  };
}

// ================= AUTOMATIC PRODUCT LAUNCH EMAIL NOTIFICATION =================

export async function notifySubscribersOnProductPublish(
  product: Product,
  appUrl: string
): Promise<ProductNotificationSummary> {
  if (!product.is_active) {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      provider: 'none',
      providerConfigured: getEmailServiceStatus().configured,
      reason: 'Draft / unpublished product — marketing email skipped.',
    };
  }

  const emailStatus = getEmailServiceStatus();
  const settings = await dataStore.getPublicSettings();
  let subscribers: StoredSubscriberInternal[] = [];
  const alreadySentEmails = new Set<string>();

  if (await hasNormalizedCustomerTables()) {
    const admin = getSupabaseAdmin();
    const [subsRes, logsRes] = await Promise.all([
      admin
        .from('newsletter_subscribers')
        .select('*')
        .eq('status', 'Active')
        .eq('verification_status', true),
      admin
        .from('product_email_logs')
        .select('subscriber_email, status')
        .eq('product_id', product.id),
    ]);
    subscribers = (subsRes.data || []) as StoredSubscriberInternal[];
    for (const l of logsRes.data || []) {
      if (l.status === 'sent') {
        alreadySentEmails.add(String(l.subscriber_email).toLowerCase());
      }
    }
  } else if (await dataStore.canUseSupabase()) {
    const [allSubs, allLogs] = await Promise.all([
      readFallbackSubscribers(),
      readFallbackEmailLogs(),
    ]);
    subscribers = allSubs.filter((s) => s.status === 'Active' && s.verification_status);
    for (const l of allLogs) {
      if (l.product_id === product.id && l.status === 'sent') {
        alreadySentEmails.add(l.subscriber_email.toLowerCase());
      }
    }
  } else {
    const database = localDb.getDb();
    subscribers = database
      .prepare("SELECT * FROM newsletter_subscribers WHERE status = 'Active' AND verification_status = 1")
      .all() as StoredSubscriberInternal[];
    const sentRows = database
      .prepare("SELECT subscriber_email FROM product_email_logs WHERE product_id = ? AND status = 'sent'")
      .all(product.id) as Array<{ subscriber_email: string }>;
    for (const r of sentRows) {
      alreadySentEmails.add(r.subscriber_email.toLowerCase());
    }
  }

  const pendingTargets = subscribers.filter(
    (s) => !alreadySentEmails.has(s.email.toLowerCase())
  );
  const skipped = subscribers.length - pendingTargets.length;

  if (pendingTargets.length === 0) {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skipped,
      provider: emailStatus.provider,
      providerConfigured: emailStatus.configured,
      reason:
        skipped > 0
          ? 'All active verified subscribers were already notified for this product.'
          : 'No active verified newsletter subscribers yet.',
    };
  }

  if (!emailStatus.configured) {
    return {
      attempted: pendingTargets.length,
      sent: 0,
      failed: 0,
      skipped,
      provider: emailStatus.provider,
      providerConfigured: false,
      reason: `Product published, but ${pendingTargets.length} subscriber(s) could not be emailed until RESEND_API_KEY or BREVO_API_KEY is added in server Secrets.`,
    };
  }

  let sent = 0;
  let failed = 0;
  const now = new Date().toISOString();
  const newLogEntries: ProductEmailLogEntry[] = [];

  for (const sub of pendingTargets) {
    const res = await sendProductLaunchEmail({
      product,
      subscriberEmail: sub.email,
      subscriberName: sub.subscriber_name,
      unsubscribeToken: sub.unsubscribe_token,
      siteName: settings.site_name,
      currencySymbol: settings.currency_symbol,
      appUrl,
    });
    if (res.ok) {
      sent += 1;
    } else {
      failed += 1;
    }

    const logEntry: ProductEmailLogEntry = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      product_id: product.id,
      product_name: product.name,
      subscriber_email: sub.email.toLowerCase(),
      status: res.ok ? 'sent' : 'failed',
      provider: res.provider,
      error_message: res.error || '',
      sent_at: now,
    };
    newLogEntries.push(logEntry);

    if (await hasNormalizedCustomerTables()) {
      await getSupabaseAdmin()
        .from('product_email_logs')
        .upsert(
          {
            product_id: product.id,
            subscriber_id: sub.id,
            subscriber_email: sub.email.toLowerCase(),
            status: logEntry.status,
            provider: logEntry.provider,
            error_message: logEntry.error_message,
            sent_at: now,
          },
          { onConflict: 'product_id,subscriber_email' }
        );
    } else if (!(await dataStore.canUseSupabase())) {
      localDb
        .getDb()
        .prepare(
          `INSERT INTO product_email_logs (product_id, subscriber_id, subscriber_email, status, provider, error_message, sent_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(product_id, subscriber_email) DO UPDATE SET
             status = excluded.status, provider = excluded.provider, error_message = excluded.error_message, sent_at = excluded.sent_at`
        )
        .run(product.id, sub.id, sub.email.toLowerCase(), logEntry.status, logEntry.provider, logEntry.error_message, now);
    }
  }

  if (await dataStore.canUseSupabase() && !(await hasNormalizedCustomerTables())) {
    const existingLogs = await readFallbackEmailLogs();
    const filtered = existingLogs.filter(
      (l) => !(l.product_id === product.id && newLogEntries.some((n) => n.subscriber_email === l.subscriber_email))
    );
    await writeFallbackEmailLogs([...newLogEntries, ...filtered]);
  } else if (!(await dataStore.canUseSupabase())) {
    await localDb.persistDbAfterWrite();
  }

  return {
    attempted: pendingTargets.length,
    sent,
    failed,
    skipped,
    provider: emailStatus.provider,
    providerConfigured: true,
  };
}

// ================= ADMIN OVERVIEW QUERIES =================

export async function getAdminRegisteredCustomersAndSubscribers(): Promise<{
  registeredCustomers: RegisteredCustomer[];
  newsletterSubscribers: NewsletterSubscriber[];
  emailLogs: ProductEmailLogEntry[];
  emailService: ReturnType<typeof getEmailServiceStatus>;
  customerSchemaTablesReady: boolean;
}> {
  const tablesReady = await hasNormalizedCustomerTables(true);
  const emailService = getEmailServiceStatus();
  let customers: StoredCustomerInternal[] = [];
  let subscribers: StoredSubscriberInternal[] = [];
  let emailLogs: ProductEmailLogEntry[] = [];
  let allOrders: OrderRecord[] = [];
  let orderLinks: Record<string, string> = {};

  if (tablesReady) {
    const admin = getSupabaseAdmin();
    const [custRes, subRes, logRes, ordersList, orderMetaRes] = await Promise.all([
      admin.from('registered_customers').select('*').order('created_at', { ascending: false }),
      admin.from('newsletter_subscribers').select('*').order('created_at', { ascending: false }),
      admin
        .from('product_email_logs')
        .select('*, products(name)')
        .order('sent_at', { ascending: false })
        .limit(100),
      supa.listAllOrders(),
      admin.from('orders').select('id, registered_customer_id, customer_email, customer_phone_normalized'),
    ]);
    customers = (custRes.data || []) as StoredCustomerInternal[];
    subscribers = (subRes.data || []) as StoredSubscriberInternal[];
    emailLogs = (logRes.data || []).map((row) => ({
      id: Number(row.id),
      product_id: Number(row.product_id),
      product_name: (row.products as { name?: string } | null)?.name || `Product #${row.product_id}`,
      subscriber_email: String(row.subscriber_email),
      status: String(row.status) as 'sent' | 'failed' | 'skipped',
      provider: String(row.provider || ''),
      error_message: String(row.error_message || ''),
      sent_at: String(row.sent_at),
    }));
    allOrders = ordersList;
    for (const r of orderMetaRes.data || []) {
      if (r.customer_email) {
        orderLinks[String(r.id)] = String(r.customer_email).toLowerCase();
      }
    }
  } else if (await dataStore.canUseSupabase()) {
    const [cList, sList, lList, oList, oLinks] = await Promise.all([
      readFallbackCustomers(),
      readFallbackSubscribers(),
      readFallbackEmailLogs(),
      supa.listAllOrders(),
      readSupabaseSettingJson<Record<string, string>>('_gb_order_customer_emails_v1', {}),
    ]);
    customers = cList;
    subscribers = sList;
    emailLogs = lList;
    allOrders = oList;
    orderLinks = oLinks;
  } else {
    const database = localDb.getDb();
    customers = database
      .prepare('SELECT * FROM registered_customers ORDER BY id DESC')
      .all() as StoredCustomerInternal[];
    subscribers = database
      .prepare('SELECT * FROM newsletter_subscribers ORDER BY id DESC')
      .all() as StoredSubscriberInternal[];
    emailLogs = database
      .prepare(
        `SELECT l.*, p.name AS product_name
         FROM product_email_logs l
         LEFT JOIN products p ON p.id = l.product_id
         ORDER BY l.sent_at DESC LIMIT 100`
      )
      .all() as ProductEmailLogEntry[];
    allOrders = localDb.listAllOrders();
    const oMeta = database.prepare('SELECT id, customer_email FROM orders').all() as Array<{
      id: number;
      customer_email: string;
    }>;
    for (const m of oMeta) {
      if (m.customer_email) orderLinks[String(m.id)] = m.customer_email.toLowerCase();
    }
  }

  const subByEmail = new Map<string, StoredSubscriberInternal>();
  for (const s of subscribers) {
    subByEmail.set((s.email_normalized || s.email).toLowerCase(), s);
  }

  const enrichedCustomers = customers.map((c) => {
    const clean = stripSensitiveCustomer(c);
    const emailNorm = clean.email.toLowerCase();
    const phoneNorm = localDb.normalizePhone(clean.phone || '');
    const matchingOrders = allOrders.filter(
      (o) =>
        orderLinks[String(o.id)] === emailNorm ||
        (phoneNorm.length >= 6 && localDb.normalizePhone(o.customer_phone) === phoneNorm)
    );
    const sub = subByEmail.get(emailNorm);
    return {
      ...clean,
      order_count: matchingOrders.length,
      total_spent: matchingOrders
        .filter((o) => o.status !== 'Cancelled')
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
      newsletter_status: (sub?.status || (clean.email_verified ? 'Active' : 'Pending')) as NewsletterSubscriptionStatus,
    };
  });

  return {
    registeredCustomers: enrichedCustomers,
    newsletterSubscribers: subscribers.map(stripPublicSubscriber),
    emailLogs,
    emailService,
    customerSchemaTablesReady: tablesReady,
  };
}

export async function getAdminRegisteredCustomerOrders(customerId: number): Promise<{
  customer: RegisteredCustomer;
  orders: OrderRecord[];
}> {
  const raw = await findCustomerById(customerId);
  if (!raw) {
    throw new Error('Registered customer not found.');
  }
  const customer = stripSensitiveCustomer(raw);
  const orders = await listOrdersForCustomer(customer);
  return { customer, orders };
}
