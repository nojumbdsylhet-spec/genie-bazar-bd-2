import { Readable } from 'node:stream';
import type { Response } from 'express';

export const APP_NAME = 'GENIE BAZAR';
export const ANDROID_PACKAGE_ID = 'com.geniebazar.app';
const REPO_PATTERN = /^[a-zA-Z0-9._-]{1,100}\/[a-zA-Z0-9._-]{1,100}$/;
const CACHE_TTL_MS = 60 * 1000;

export interface ReleaseAssetMeta {
  id: number;
  name: string;
  sizeBytes: number;
  downloadUrl: string;
  contentType: string;
  sha256: string | null;
}

export interface ResolvedAppRelease {
  available: boolean;
  configured: boolean;
  repo: string;
  appName: string;
  packageId: string;
  version: string | null;
  tagName: string | null;
  releaseTitle: string | null;
  releaseNotes: string | null;
  publishedAt: string | null;
  apkName: string | null;
  fileSizeBytes: number | null;
  sha256: string | null;
  reason: string;
  checkedAt: string;
}

interface InternalCacheEntry {
  cacheKey: string;
  expiresAt: number;
  publicMeta: ResolvedAppRelease;
  asset: ReleaseAssetMeta | null;
}

let cachedRelease: InternalCacheEntry | null = null;

export function normalizeGitHubRepo(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (!trimmed) return '';

  // Allow pasting a full https://github.com/owner/repo URL safely
  if (trimmed.startsWith('https://github.com/')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() === 'github.com') {
        const parts = parsed.pathname
          .replace(/^\/+|\/+$/g, '')
          .split('/')
          .filter(Boolean);
        if (parts.length >= 2) {
          trimmed = `${parts[0]}/${parts[1].replace(/\.git$/i, '')}`;
        }
      }
    } catch {
      return '';
    }
  }

  trimmed = trimmed.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  return REPO_PATTERN.test(trimmed) ? trimmed : '';
}

export function isValidGitHubRepo(raw?: string | null): boolean {
  if (!raw || !raw.trim()) return true; // blank means not configured yet
  return Boolean(normalizeGitHubRepo(raw));
}

function isAllowedGitHubDownloadHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'github.com' ||
    lower === 'api.github.com' ||
    lower === 'objects.githubusercontent.com' ||
    lower === 'release-assets.githubusercontent.com' ||
    lower === 'github-releases.githubusercontent.com' ||
    lower.endsWith('.githubusercontent.com')
  );
}

function sanitizeApkFilename(rawName: string): string {
  const base = rawName
    .replace(/[\r\n"\\/:*?<>|]+/g, '_')
    .replace(/\s+/g, '-')
    .trim();
  if (!base) return 'genie-bazar.apk';
  return base.toLowerCase().endsWith('.apk') ? base : `${base}.apk`;
}

function extractSha256(asset: Record<string, unknown>, releaseNotes: string): string | null {
  const digest = typeof asset.digest === 'string' ? asset.digest.trim() : '';
  if (digest.toLowerCase().startsWith('sha256:')) {
    const hash = digest.slice(7).trim();
    if (/^[a-fA-F0-9]{64}$/.test(hash)) return hash.toLowerCase();
  }
  const match = releaseNotes.match(/sha-?256[:\s`]+([a-fA-F0-9]{64})/i);
  return match ? match[1].toLowerCase() : null;
}

function getGitHubHeaders(accept: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    'User-Agent': 'GENIE-BAZAR-App-Release-Server/1.0',
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function pickApkAsset(assets: unknown): Record<string, unknown> | null {
  if (!Array.isArray(assets)) return null;
  const apkAssets = assets.filter((item): item is Record<string, unknown> => {
    if (!item || typeof item !== 'object') return false;
    const name = typeof (item as { name?: unknown }).name === 'string' ? (item as { name: string }).name : '';
    const state = typeof (item as { state?: unknown }).state === 'string' ? (item as { state: string }).state : 'uploaded';
    return name.toLowerCase().endsWith('.apk') && state === 'uploaded';
  });
  if (apkAssets.length === 0) return null;
  // Prefer release-signed APK naming over debug if multiple exist
  const preferred = apkAssets.find((a) => /release/i.test(String(a.name || ''))) || apkAssets[0];
  return preferred;
}

function stripLeadingVersionV(tag: string): string {
  return tag.trim().replace(/^v(?=\d)/i, '');
}

async function fetchReleaseInternal(
  configuredRepo: string,
  forceRefresh = false
): Promise<{ publicMeta: ResolvedAppRelease; asset: ReleaseAssetMeta | null }> {
  const repo = normalizeGitHubRepo(configuredRepo || process.env.GITHUB_RELEASES_REPO || '');
  const nowIso = new Date().toISOString();

  if (!repo) {
    return {
      publicMeta: {
        available: false,
        configured: false,
        repo: '',
        appName: APP_NAME,
        packageId: ANDROID_PACKAGE_ID,
        version: null,
        tagName: null,
        releaseTitle: null,
        releaseNotes: null,
        publishedAt: null,
        apkName: null,
        fileSizeBytes: null,
        sha256: null,
        reason:
          'Official Android APK release repository is not connected yet. Download will activate automatically once the real APK is published on GitHub Releases.',
        checkedAt: nowIso,
      },
      asset: null,
    };
  }

  if (
    !forceRefresh &&
    cachedRelease &&
    cachedRelease.cacheKey === repo &&
    cachedRelease.expiresAt > Date.now()
  ) {
    return { publicMeta: cachedRelease.publicMeta, asset: cachedRelease.asset };
  }

  const [owner, name] = repo.split('/');
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/releases/latest`;

  try {
    const res = await fetch(apiUrl, {
      headers: getGitHubHeaders('application/vnd.github+json'),
      signal: AbortSignal.timeout(10000),
    });

    let data: Record<string, unknown> | null = null;

    if (res.status === 404) {
      // Fallback: GitHub /releases/latest excludes pre-releases. Check /releases for any published non-draft release.
      const listUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/releases?per_page=10`;
      const listRes = await fetch(listUrl, {
        headers: getGitHubHeaders('application/vnd.github+json'),
        signal: AbortSignal.timeout(10000),
      });
      if (listRes.ok) {
        const list = (await listRes.json()) as unknown;
        if (Array.isArray(list)) {
          const published = list.filter(
            (item): item is Record<string, unknown> =>
              Boolean(item && typeof item === 'object' && !(item as { draft?: boolean }).draft)
          );
          data =
            published.find((item) => Boolean(pickApkAsset(item.assets))) ||
            published[0] ||
            null;
        }
      }

      if (!data) {
        const publicMeta: ResolvedAppRelease = {
          available: false,
          configured: true,
          repo,
          appName: APP_NAME,
          packageId: ANDROID_PACKAGE_ID,
          version: null,
          tagName: null,
          releaseTitle: null,
          releaseNotes: null,
          publishedAt: null,
          apkName: null,
          fileSizeBytes: null,
          sha256: null,
          reason:
            'No official APK release has been published yet. Please check back soon once the signed release APK is uploaded to GitHub Releases.',
          checkedAt: nowIso,
        };
        cachedRelease = {
          cacheKey: repo,
          expiresAt: Date.now() + 30000,
          publicMeta,
          asset: null,
        };
        return { publicMeta, asset: null };
      }
    } else if (!res.ok) {
      const publicMeta: ResolvedAppRelease = {
        available: false,
        configured: true,
        repo,
        appName: APP_NAME,
        packageId: ANDROID_PACKAGE_ID,
        version: null,
        tagName: null,
        releaseTitle: null,
        releaseNotes: null,
        publishedAt: null,
        apkName: null,
        fileSizeBytes: null,
        sha256: null,
        reason: 'Unable to reach GitHub Releases right now. Please try refreshing in a moment.',
        checkedAt: nowIso,
      };
      return { publicMeta, asset: null };
    } else {
      data = (await res.json()) as Record<string, unknown>;
    }
    const tagName = typeof data.tag_name === 'string' ? data.tag_name.trim() : '';
    const releaseTitle =
      typeof data.name === 'string' && data.name.trim() ? data.name.trim() : tagName || null;
    const releaseNotes =
      typeof data.body === 'string' ? data.body.trim().slice(0, 4000) : null;
    const publishedAt =
      typeof data.published_at === 'string' ? data.published_at : null;
    const apk = pickApkAsset(data.assets);

    if (!apk || typeof apk.browser_download_url !== 'string') {
      const publicMeta: ResolvedAppRelease = {
        available: false,
        configured: true,
        repo,
        appName: APP_NAME,
        packageId: ANDROID_PACKAGE_ID,
        version: tagName ? stripLeadingVersionV(tagName) : null,
        tagName: tagName || null,
        releaseTitle,
        releaseNotes,
        publishedAt,
        apkName: null,
        fileSizeBytes: null,
        sha256: null,
        reason:
          'A release exists on GitHub, but no installable .apk file is attached yet. Download will activate automatically when an APK asset is published.',
        checkedAt: nowIso,
      };
      cachedRelease = {
        cacheKey: repo,
        expiresAt: Date.now() + 30000,
        publicMeta,
        asset: null,
      };
      return { publicMeta, asset: null };
    }

    const parsedDownload = new URL(apk.browser_download_url);
    if (
      parsedDownload.protocol !== 'https:' ||
      !isAllowedGitHubDownloadHost(parsedDownload.hostname)
    ) {
      throw new Error('Unexpected release asset host.');
    }

    const assetName = sanitizeApkFilename(String(apk.name || 'genie-bazar.apk'));
    const sizeBytes = Number(apk.size) > 0 ? Math.floor(Number(apk.size)) : 0;
    const sha256 = extractSha256(apk, releaseNotes || '');

    const assetMeta: ReleaseAssetMeta = {
      id: Number(apk.id) || 0,
      name: assetName,
      sizeBytes,
      downloadUrl: parsedDownload.toString(),
      contentType: 'application/vnd.android.package-archive',
      sha256,
    };

    const publicMeta: ResolvedAppRelease = {
      available: true,
      configured: true,
      repo,
      appName: APP_NAME,
      packageId: ANDROID_PACKAGE_ID,
      version: tagName ? stripLeadingVersionV(tagName) : 'latest',
      tagName: tagName || null,
      releaseTitle,
      releaseNotes,
      publishedAt,
      apkName: assetName,
      fileSizeBytes: sizeBytes > 0 ? sizeBytes : null,
      sha256,
      reason: '',
      checkedAt: nowIso,
    };

    cachedRelease = {
      cacheKey: repo,
      expiresAt: Date.now() + CACHE_TTL_MS,
      publicMeta,
      asset: assetMeta,
    };

    return { publicMeta, asset: assetMeta };
  } catch {
    const publicMeta: ResolvedAppRelease = {
      available: false,
      configured: true,
      repo,
      appName: APP_NAME,
      packageId: ANDROID_PACKAGE_ID,
      version: null,
      tagName: null,
      releaseTitle: null,
      releaseNotes: null,
      publishedAt: null,
      apkName: null,
      fileSizeBytes: null,
      sha256: null,
      reason: 'Could not verify the latest APK release right now. Please try again shortly.',
      checkedAt: nowIso,
    };
    return { publicMeta, asset: null };
  }
}

export async function getPublicAppReleaseInfo(
  configuredRepo: string,
  forceRefresh = false
): Promise<ResolvedAppRelease> {
  const { publicMeta } = await fetchReleaseInternal(configuredRepo, forceRefresh);
  return publicMeta;
}

export function clearAppReleaseCache(): void {
  cachedRelease = null;
}

/**
 * Fetches an allowlisted GitHub HTTPS asset URL manually following up to 3 redirects,
 * ensuring every redirect hop remains strictly on HTTPS GitHub domains.
 */
async function fetchGitHubAssetWithSafeRedirects(initialUrl: string): Promise<globalThis.Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop < 4; hop++) {
    const parsed = new URL(currentUrl);
    if (
      parsed.protocol !== 'https:' ||
      !isAllowedGitHubDownloadHost(parsed.hostname)
    ) {
      throw new Error('Blocked unsafe download redirect target.');
    }

    const res = await fetch(parsed.toString(), {
      headers: getGitHubHeaders('application/octet-stream'),
      redirect: 'manual',
      signal: AbortSignal.timeout(30000),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Redirect response missing location header.');
      }
      currentUrl = new URL(location, parsed.toString()).toString();
      continue;
    }

    return res;
  }
  throw new Error('Too many redirects while fetching APK asset.');
}

export async function streamLatestApkDownload(
  configuredRepo: string,
  res: Response
): Promise<void> {
  const { publicMeta, asset } = await fetchReleaseInternal(configuredRepo, false);
  if (!publicMeta.available || !asset) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({
      error: publicMeta.reason || 'No official APK release is available yet.',
    });
    return;
  }

  let upstream: globalThis.Response;
  try {
    upstream = await fetchGitHubAssetWithSafeRedirects(asset.downloadUrl);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({
      error: 'Unable to stream the APK from GitHub Releases right now. Please retry.',
    });
    return;
  }

  if (!upstream.ok || !upstream.body) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({
      error: 'GitHub Releases did not return a valid APK stream.',
    });
    return;
  }

  const upstreamLength = upstream.headers.get('content-length');
  const finalSize =
    upstreamLength && Number(upstreamLength) > 0
      ? Number(upstreamLength)
      : asset.sizeBytes > 0
      ? asset.sizeBytes
      : null;

  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${sanitizeApkFilename(asset.name)}"`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (publicMeta.version) {
    res.setHeader('X-App-Version', publicMeta.version);
  }
  if (finalSize) {
    res.setHeader('Content-Length', String(finalSize));
  }

  const nodeStream = Readable.fromWeb(
    upstream.body as unknown as import('node:stream/web').ReadableStream
  );
  nodeStream.on('error', () => {
    if (!res.headersSent) {
      res.status(502).end();
    } else {
      res.end();
    }
  });
  nodeStream.pipe(res);
}
