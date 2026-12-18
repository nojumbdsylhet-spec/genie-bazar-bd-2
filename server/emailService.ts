import type { EmailServiceStatus, Product } from '../src/types.ts';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeAbsoluteUrl(raw: string, appUrl: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const base = appUrl.replace(/\/+$/, '');
    return base ? `${base}${trimmed}` : '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function resolveAppUrl(reqOriginHeader?: string): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  const headerUrl = (reqOriginHeader || '').trim().replace(/\/+$/, '');
  if (headerUrl && (headerUrl.startsWith('https://') || headerUrl.startsWith('http://'))) {
    return headerUrl;
  }
  return 'http://localhost:3000';
}

export function getEmailServiceStatus(): EmailServiceStatus {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  const fromEmail = (
    process.env.RESEND_FROM_EMAIL ||
    process.env.BREVO_FROM_EMAIL ||
    process.env.BREVO_SENDER_EMAIL ||
    process.env.EMAIL_FROM ||
    process.env.ADMIN_EMAIL ||
    'onboarding@resend.dev'
  ).trim();

  if (resendKey) {
    return {
      configured: true,
      provider: 'resend',
      fromEmail,
    };
  }
  if (brevoKey) {
    return {
      configured: true,
      provider: 'brevo',
      fromEmail,
    };
  }
  return {
    configured: false,
    provider: 'supabase-auth-only',
    fromEmail: '',
  };
}

export async function sendTransactionalEmail(input: {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}): Promise<{ ok: boolean; provider: string; error?: string }> {
  const status = getEmailServiceStatus();
  const fromName = (process.env.EMAIL_FROM_NAME || 'GENIE BAZAR').trim() || 'GENIE BAZAR';

  if (status.provider === 'resend') {
    const apiKey = (process.env.RESEND_API_KEY || '').trim();
    const fromHeader = status.fromEmail.includes('<')
      ? status.fromEmail
      : `${fromName} <${status.fromEmail}>`;

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
          ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          ok: false,
          provider: 'resend',
          error: `Resend HTTP ${res.status}: ${errBody.slice(0, 200)}`,
        };
      }
      return { ok: true, provider: 'resend' };
    } catch (err) {
      return {
        ok: false,
        provider: 'resend',
        error: err instanceof Error ? err.message : 'Resend network error',
      };
    }
  }

  if (status.provider === 'brevo') {
    const apiKey = (process.env.BREVO_API_KEY || '').trim();
    const senderEmail = status.fromEmail.replace(/^.*<([^>]+)>.*$/, '$1').trim();
    if (!senderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
      return {
        ok: false,
        provider: 'brevo',
        error: 'BREVO_FROM_EMAIL / EMAIL_FROM must be a valid verified sender email.',
      };
    }

    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: fromName, email: senderEmail },
          to: [{ email: input.to, name: input.toName || input.to }],
          subject: input.subject,
          htmlContent: input.html,
          textContent: input.text,
          ...(input.replyTo ? { replyTo: { email: input.replyTo } } : {}),
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          ok: false,
          provider: 'brevo',
          error: `Brevo HTTP ${res.status}: ${errBody.slice(0, 200)}`,
        };
      }
      return { ok: true, provider: 'brevo' };
    } catch (err) {
      return {
        ok: false,
        provider: 'brevo',
        error: err instanceof Error ? err.message : 'Brevo network error',
      };
    }
  }

  return {
    ok: false,
    provider: 'none',
    error: 'No email delivery provider API key (RESEND_API_KEY or BREVO_API_KEY) is configured.',
  };
}

export async function sendCustomerVerificationEmail(input: {
  email: string;
  fullName: string;
  verifyUrl: string;
  siteName: string;
}): Promise<{ ok: boolean; provider: string; error?: string }> {
  const safeName = escapeHtml(input.fullName || 'Customer');
  const safeSite = escapeHtml(input.siteName || 'GENIE BAZAR');
  const safeUrl = sanitizeAbsoluteUrl(input.verifyUrl, input.verifyUrl);

  const html = `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background:#f4f8f4; padding:28px 16px; color:#003B24;">
    <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #d5e6d8; border-radius:16px; overflow:hidden;">
      <div style="background:#003B24; padding:22px 24px; color:#ffffff;">
        <h1 style="margin:0; font-size:20px; font-weight:700; letter-spacing:0.3px;">${safeSite}</h1>
        <p style="margin:6px 0 0; font-size:13px; color:#EAF7E8;">Verify Your Customer Email</p>
      </div>
      <div style="padding:24px; font-size:14px; line-height:1.65; color:#003B24;">
        <p style="margin-top:0;">Assalamu Alaikum / Hello <strong>${safeName}</strong>,</p>
        <p>Thank you for creating a customer account at <strong>${safeSite}</strong>. Please click the button below to verify your email address and activate your account.</p>
        <p style="background:#EAF7E8; border-left:4px solid #008A2E; padding:12px 14px; border-radius:8px; font-size:13px;">
          Once verified, your account will automatically receive new product launch &amp; offer email updates. You can unsubscribe anytime with one click.
        </p>
        <div style="text-align:center; margin:24px 0;">
          <a href="${escapeHtml(safeUrl)}" style="display:inline-block; background:#008A2E; color:#ffffff; text-decoration:none; font-weight:700; padding:12px 26px; border-radius:10px; font-size:14px;">
            Verify Email &amp; Activate Account
          </a>
        </div>
        <p style="font-size:12px; color:#4b6b5d; word-break:break-all;">
          If the button does not work, copy and paste this link into your browser:<br />
          <a href="${escapeHtml(safeUrl)}" style="color:#008A2E;">${escapeHtml(safeUrl)}</a>
        </p>
      </div>
    </div>
  </div>`;

  const text = `Hello ${input.fullName || 'Customer'},\n\nPlease verify your email to activate your ${input.siteName || 'GENIE BAZAR'} customer account and newsletter updates:\n${safeUrl}\n`;

  return sendTransactionalEmail({
    to: input.email,
    toName: input.fullName,
    subject: `Verify your ${input.siteName || 'GENIE BAZAR'} account`,
    html,
    text,
  });
}

export async function sendCustomerPasswordResetEmail(input: {
  email: string;
  fullName: string;
  resetUrl: string;
  siteName: string;
}): Promise<{ ok: boolean; provider: string; error?: string }> {
  const safeName = escapeHtml(input.fullName || 'Customer');
  const safeSite = escapeHtml(input.siteName || 'GENIE BAZAR');
  const safeUrl = sanitizeAbsoluteUrl(input.resetUrl, input.resetUrl);

  const html = `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background:#f4f8f4; padding:28px 16px; color:#003B24;">
    <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #d5e6d8; border-radius:16px; overflow:hidden;">
      <div style="background:#003B24; padding:22px 24px; color:#ffffff;">
        <h1 style="margin:0; font-size:20px; font-weight:700;">${safeSite}</h1>
        <p style="margin:6px 0 0; font-size:13px; color:#FFD43B;">Password Reset Request</p>
      </div>
      <div style="padding:24px; font-size:14px; line-height:1.65;">
        <p style="margin-top:0;">Hello <strong>${safeName}</strong>,</p>
        <p>We received a request to reset your ${safeSite} customer account password. Click below to choose a new password (valid for 30 minutes):</p>
        <div style="text-align:center; margin:24px 0;">
          <a href="${escapeHtml(safeUrl)}" style="display:inline-block; background:#008A2E; color:#ffffff; text-decoration:none; font-weight:700; padding:12px 26px; border-radius:10px; font-size:14px;">
            Reset My Password
          </a>
        </div>
        <p style="font-size:12px; color:#4b6b5d;">If you did not request this, you can safely ignore this email.</p>
      </div>
    </div>
  </div>`;

  const text = `Hello ${input.fullName || 'Customer'},\n\nReset your ${input.siteName || 'GENIE BAZAR'} password using this link:\n${safeUrl}\n`;

  return sendTransactionalEmail({
    to: input.email,
    toName: input.fullName,
    subject: `Reset your ${input.siteName || 'GENIE BAZAR'} password`,
    html,
    text,
  });
}

export async function sendProductLaunchEmail(input: {
  product: Product;
  subscriberEmail: string;
  subscriberName: string;
  unsubscribeToken: string;
  siteName: string;
  currencySymbol: string;
  appUrl: string;
}): Promise<{ ok: boolean; provider: string; error?: string }> {
  const safeSite = escapeHtml(input.siteName || 'GENIE BAZAR');
  const safeProductName = escapeHtml(input.product.name);
  const safeDescription = escapeHtml(
    input.product.description || 'Explore this newly arrived product at GENIE BAZAR.'
  );
  const currency = escapeHtml(input.currencySymbol || '৳');
  const base = input.appUrl.replace(/\/+$/, '');
  const viewProductUrl = `${base}/?product=${encodeURIComponent(String(input.product.id))}`;
  const unsubscribeUrl = `${base}/?view=unsubscribe&token=${encodeURIComponent(
    input.unsubscribeToken
  )}`;
  const rawImage = Array.isArray(input.product.images) ? input.product.images[0] || '' : '';
  const imageUrl = sanitizeAbsoluteUrl(rawImage, base);

  const hasOffer =
    input.product.compare_at_price !== null &&
    Number(input.product.compare_at_price) > Number(input.product.price);
  const sellingPriceFormatted = `${currency}${Number(input.product.price).toLocaleString('en-US')}`;
  const originalPriceFormatted = hasOffer
    ? `${currency}${Number(input.product.compare_at_price).toLocaleString('en-US')}`
    : '';

  const html = `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background:#f4f8f4; padding:28px 16px; color:#003B24;">
    <div style="max-width:580px; margin:0 auto; background:#ffffff; border:1px solid #d5e6d8; border-radius:16px; overflow:hidden;">
      <div style="background:#003B24; padding:20px 24px; color:#ffffff; display:flex; align-items:center; justify-content:space-between;">
        <div>
          <h1 style="margin:0; font-size:20px; font-weight:700;">${safeSite}</h1>
          <p style="margin:4px 0 0; font-size:12px; color:#FFD43B; font-weight:600;">NEW PRODUCT ARRIVAL</p>
        </div>
      </div>
      ${
        imageUrl
          ? `<div style="background:#EAF7E8; text-align:center; padding:16px;">
              <img src="${escapeHtml(imageUrl)}" alt="${safeProductName}" style="max-width:100%; max-height:300px; border-radius:12px; object-fit:cover;" />
             </div>`
          : ''
      }
      <div style="padding:24px; font-size:14px; line-height:1.65; color:#003B24;">
        <h2 style="margin:0 0 10px; font-size:20px; font-weight:700; color:#003B24;">${safeProductName}</h2>
        <div style="margin:12px 0 16px; padding:12px 14px; background:#EAF7E8; border-radius:10px;">
          ${
            hasOffer
              ? `<span style="font-size:12px; font-weight:700; color:#008A2E; text-transform:uppercase; display:block;">Offer Price</span>
                 <span style="font-size:22px; font-weight:800; color:#003B24;">${sellingPriceFormatted}</span>
                 <span style="font-size:14px; color:#6b7d73; text-decoration:line-through; margin-left:10px;">${originalPriceFormatted}</span>`
              : `<span style="font-size:12px; font-weight:700; color:#008A2E; text-transform:uppercase; display:block;">Product Price</span>
                 <span style="font-size:22px; font-weight:800; color:#003B24;">${sellingPriceFormatted}</span>`
          }
        </div>
        <p style="margin:0 0 22px; color:#2b4a3b;">${safeDescription}</p>
        <div style="text-align:center; margin:24px 0;">
          <a href="${escapeHtml(viewProductUrl)}" style="display:inline-block; background:#008A2E; color:#ffffff; text-decoration:none; font-weight:700; padding:13px 28px; border-radius:10px; font-size:14px;">
            View Product
          </a>
        </div>
        <hr style="border:none; border-top:1px solid #e3ece4; margin:24px 0 16px;" />
        <p style="margin:0; font-size:11px; color:#5e786c; text-align:center;">
          You are receiving this email because you verified your ${safeSite} customer account.<br />
          Don&apos;t want product update emails anymore?
          <a href="${escapeHtml(unsubscribeUrl)}" style="color:#008A2E; font-weight:600;">Unsubscribe here</a>.
        </p>
      </div>
    </div>
  </div>`;

  const text = `${input.siteName} — New Product: ${input.product.name}\nPrice: ${
    hasOffer ? `${sellingPriceFormatted} (Was ${originalPriceFormatted})` : sellingPriceFormatted
  }\n\n${input.product.description || ''}\n\nView Product: ${viewProductUrl}\n\nUnsubscribe: ${unsubscribeUrl}\n`;

  return sendTransactionalEmail({
    to: input.subscriberEmail,
    toName: input.subscriberName,
    subject: `New Arrival: ${input.product.name} — ${input.siteName}`,
    html,
    text,
  });
}
