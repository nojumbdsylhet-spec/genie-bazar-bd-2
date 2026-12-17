export function safeCurrencySymbol(currencySymbol = '৳'): string {
  const trimmedSymbol = typeof currencySymbol === 'string' ? currencySymbol.trim() : '';
  return !trimmedSymbol || /^[\d.,+\-\s]+$/.test(trimmedSymbol) ? '৳' : trimmedSymbol;
}

export function formatPrice(amount: number, currencySymbol = '৳'): string {
  const num = Number.isFinite(amount) ? amount : 0;
  const symbol = safeCurrencySymbol(currencySymbol);
  return `${symbol}${num.toLocaleString('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isSafeHttpOrLocalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
