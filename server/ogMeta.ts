import fs from 'fs';
import path from 'path';
import type { Product, PublicNewsArticle, PublicSettings } from '../src/types.ts';

export const DEFAULT_PUBLIC_ORIGIN = 'https://genie-bazar-bd.vercel.app';

export interface OgMetaPayload {
  title: string;
  description: string;
  imageUrl: string;
  imageType: string;
  imageAlt: string;
  canonicalUrl: string;
  siteName: string;
  type: 'product' | 'article' | 'website';
  publishedTime?: string;
  priceAmount?: number;
  priceCurrency?: string;
  availability?: 'https://schema.org/InStock' | 'https://schema.org/OutOfStock';
}

export function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function collapseText(raw: string, maxLen: number): string {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

export function resolvePublicOrigin(
  protocol: string,
  hostHeader: string | undefined
): string {
  const rawHost = String(hostHeader || '').split(',')[0].trim();
  if (
    !rawHost ||
    rawHost.includes('localhost') ||
    rawHost.includes('127.0.0.1') ||
    !/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost)
  ) {
    return DEFAULT_PUBLIC_ORIGIN;
  }
  const safeProto = protocol === 'http' ? 'http' : 'https';
  return `${safeProto}://${rawHost}`;
}

export function resolveSafeImageUrl(rawUrl: string | undefined, origin: string): string {
  const fallback = `${origin}/brand/genie-bazar-logo.png`;
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return `${origin}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function detectImageMimeType(url: string): string {
  const lower = url.split('?')[0].split('#')[0].toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/jpeg';
}

function currencyCodeFromSymbol(symbol: string): string {
  const s = (symbol || '').trim().toUpperCase();
  if (s === '৳' || s === 'BDT' || s === 'TK') return 'BDT';
  if (s === '$' || s === 'USD') return 'USD';
  if (s === '£' || s === 'GBP') return 'GBP';
  if (s === '€' || s === 'EUR') return 'EUR';
  if (s === '₹' || s === 'INR') return 'INR';
  return 'BDT';
}

export function buildProductOgMeta(
  product: Product,
  settings: PublicSettings,
  origin: string
): OgMetaPayload {
  const siteName = settings.site_name || 'GENIE BAZAR';
  const symbol = settings.currency_symbol || '৳';
  const shortName = collapseText(product.name, 90);
  const formattedPrice = `${symbol}${Number(product.price || 0).toLocaleString('en-US', {
    maximumFractionDigits: 2,
  })}`;
  const title = `${shortName} — ${formattedPrice} | ${siteName}`;

  const descSource = product.description?.trim()
    ? product.description
    : `${shortName} (${formattedPrice}) — Order now or shop online at ${siteName}. Nationwide delivery across Bangladesh.`;
  const description = collapseText(descSource, 160);

  const primaryImage = Array.isArray(product.images)
    ? product.images.find((u) => typeof u === 'string' && u.trim().length > 0) || ''
    : '';
  const imageUrl = resolveSafeImageUrl(primaryImage, origin);
  const imageType = detectImageMimeType(imageUrl);
  const canonicalUrl = `${origin}/p/${product.id}`;

  return {
    title,
    description,
    imageUrl,
    imageType,
    imageAlt: shortName,
    canonicalUrl,
    siteName,
    type: 'product',
    priceAmount: Number(product.price || 0),
    priceCurrency: currencyCodeFromSymbol(symbol),
    availability:
      product.stock > 0 || (product.product_type === 'external' && Boolean(product.external_url))
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
  };
}

export function buildNewsOgMeta(
  article: PublicNewsArticle,
  siteName: string,
  origin: string
): OgMetaPayload {
  const brand = siteName || 'GENIE BAZAR';
  const headline = collapseText(article.title, 110);
  const title = `${headline} | ${brand} News`;
  const summarySource = (article.summary || article.body || headline).trim();
  const description = collapseText(summarySource, 160);

  // Strictly use ONLY the article's own verified public HTTPS image (never the GENIE BAZAR or Vercel logo)
  let safeImageUrl = '';
  if (article.image_url && typeof article.image_url === 'string') {
    const trimmed = article.image_url.trim();
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:') {
        safeImageUrl = parsed.toString();
      }
    } catch {
      safeImageUrl = '';
    }
  }

  const imageType = safeImageUrl ? detectImageMimeType(safeImageUrl) : '';
  const canonicalUrl = `${origin}/news/${encodeURIComponent(article.id)}`;

  return {
    title,
    description,
    imageUrl: safeImageUrl,
    imageType,
    imageAlt: collapseText(article.image_alt || headline, 120),
    canonicalUrl,
    siteName: `${brand} News`,
    type: 'article',
    publishedTime: article.published_at,
  };
}

function buildMetaBlock(og: OgMetaPayload): string {
  const t = escapeHtmlAttr(og.title);
  const d = escapeHtmlAttr(og.description);
  const img = escapeHtmlAttr(og.imageUrl);
  const imgType = escapeHtmlAttr(og.imageType);
  const imgAlt = escapeHtmlAttr(og.imageAlt);
  const url = escapeHtmlAttr(og.canonicalUrl);
  const site = escapeHtmlAttr(og.siteName);
  const hasImage = Boolean(og.imageUrl);

  const lines: string[] = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${og.type}" />`,
    `<meta property="og:site_name" content="${site}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${url}" />`,
  ];

  if (hasImage) {
    lines.push(
      `<meta property="og:image" content="${img}" />`,
      `<meta property="og:image:secure_url" content="${img}" />`,
      `<meta property="og:image:type" content="${imgType}" />`,
      `<meta property="og:image:alt" content="${imgAlt}" />`
    );
  }

  lines.push(
    `<meta name="twitter:card" content="${hasImage ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`
  );

  if (hasImage) {
    lines.push(
      `<meta name="twitter:image" content="${img}" />`,
      `<meta name="twitter:image:alt" content="${imgAlt}" />`
    );
  }

  if (og.type === 'article') {
    if (og.publishedTime) {
      lines.push(
        `<meta property="article:published_time" content="${escapeHtmlAttr(og.publishedTime)}" />`
      );
    }
    const articleSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: og.imageAlt,
      description: og.description,
      datePublished: og.publishedTime || undefined,
      mainEntityOfPage: og.canonicalUrl,
      publisher: {
        '@type': 'Organization',
        name: og.siteName,
      },
    };
    if (hasImage) {
      articleSchema.image = [og.imageUrl];
    }
    lines.push(
      `<script type="application/ld+json">${JSON.stringify(articleSchema).replace(/<\/script/gi, '<\\/script')}</script>`
    );
  }

  if (og.type === 'product' && typeof og.priceAmount === 'number') {
    const currency = escapeHtmlAttr(og.priceCurrency || 'BDT');
    lines.push(
      `<meta property="product:price:amount" content="${escapeHtmlAttr(String(og.priceAmount))}" />`,
      `<meta property="product:price:currency" content="${currency}" />`
    );

    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: og.imageAlt,
      description: og.description,
      image: [og.imageUrl],
      url: og.canonicalUrl,
      offers: {
        '@type': 'Offer',
        price: og.priceAmount,
        priceCurrency: og.priceCurrency || 'BDT',
        availability: og.availability || 'https://schema.org/InStock',
        url: og.canonicalUrl,
      },
    }).replace(/<\/script/gi, '<\\/script');

    lines.push(`<script type="application/ld+json">${jsonLd}</script>`);
  }

  return lines.join('\n    ');
}

export function injectOgMetaIntoHtml(html: string, og: OgMetaPayload): string {
  // Strip existing static SEO/OG/Twitter tags so crawlers never pick the website logo first
  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta\s+name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+property=["']article:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+property=["']product:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>\s*/gi, '');

  const metaBlock = `\n    ${buildMetaBlock(og)}\n`;
  if (/<meta\s+charset=["'][^"']+["']\s*\/?>/i.test(stripped)) {
    return stripped.replace(
      /(<meta\s+charset=["'][^"']+["']\s*\/?>)/i,
      `$1${metaBlock}`
    );
  }
  if (/<head[^>]*>/i.test(stripped)) {
    return stripped.replace(/(<head[^>]*>)/i, `$1${metaBlock}`);
  }
  if (/<\/head>/i.test(stripped)) {
    return stripped.replace(/<\/head>/i, `${metaBlock}  </head>`);
  }
  return `${metaBlock}${stripped}`;
}

export function readBuiltIndexHtml(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        if (content.includes('<div id="root">')) {
          return content;
        }
      }
    } catch {
      // ignore read failure and try next candidate
    }
  }
  return null;
}

export function renderFallbackProductHtml(og: OgMetaPayload, redirectUrl: string): string {
  const safeRedirect = escapeHtmlAttr(redirectUrl);
  const jsRedirect = JSON.stringify(redirectUrl).replace(/<\/script/gi, '<\\/script');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${buildMetaBlock(og)}
    <meta http-equiv="refresh" content="0;url=${safeRedirect}" />
  </head>
  <body>
    <p><a href="${safeRedirect}">Open ${escapeHtmlAttr(og.imageAlt)} on ${escapeHtmlAttr(og.siteName)}</a></p>
    <script>window.location.replace(${jsRedirect});</script>
  </body>
</html>`;
}
