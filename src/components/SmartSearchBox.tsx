import { Clock, Search, Tag, Trash2, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { formatPrice } from '../lib/format.ts';
import {
  cleanSearchKeyword,
  matchCategoriesSmart,
  normalizeSearchText,
  searchProductsSmart,
} from '../lib/smartSearch.ts';
import type { Category, Product } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

const RECENT_SEARCHES_KEY = 'geniebazar_recent_searches_v1';
const CLIENT_TRACK_KEY_STORAGE = 'geniebazar_search_ckey_v1';
const MAX_RECENT_SEARCHES = 6;

function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(keyword: string): string[] {
  const cleaned = cleanSearchKeyword(keyword);
  if (!cleaned) return readRecentSearches();
  const norm = normalizeSearchText(cleaned);
  const prev = readRecentSearches().filter((item) => normalizeSearchText(item) !== norm);
  const next = [cleaned, ...prev].slice(0, MAX_RECENT_SEARCHES);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

function removeRecentSearch(keyword: string): string[] {
  const norm = normalizeSearchText(keyword);
  const next = readRecentSearches().filter((item) => normalizeSearchText(item) !== norm);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

function clearAllRecentSearches(): string[] {
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // ignore storage errors
  }
  return [];
}

function getClientTrackKey(): string {
  try {
    let key = window.sessionStorage.getItem(CLIENT_TRACK_KEY_STORAGE);
    if (!key) {
      key = Math.random().toString(36).slice(2, 12);
      window.sessionStorage.setItem(CLIENT_TRACK_KEY_STORAGE, key);
    }
    return key;
  } catch {
    return 'anon';
  }
}

export function trackCustomerSearchNonBlocking(keyword: string): void {
  const cleaned = cleanSearchKeyword(keyword);
  if (!cleaned || normalizeSearchText(cleaned).length < 2) return;
  try {
    const payload = JSON.stringify({
      keyword: cleaned,
      client_key: getClientTrackKey(),
    });
    void fetch('/api/search/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Non-fatal: never slow down or interrupt customer search
    });
  } catch {
    // ignore client tracking errors
  }
}

interface SmartSearchBoxProps {
  id: string;
  compact?: boolean;
  placeholder?: string;
  value: string;
  products: Product[];
  categories: Category[];
  currencySymbol: string;
  onChange: (value: string) => void;
  onSubmitSearch: (keyword: string) => void;
  onSelectProduct: (product: Product) => void;
  onSelectCategory: (categoryId: number) => void;
}

export function SmartSearchBox({
  id,
  compact = false,
  placeholder = 'Search products, brands, categories...',
  value,
  products,
  categories,
  currencySymbol,
  onChange,
  onSubmitSearch,
  onSelectProduct,
  onSelectCategory,
}: SmartSearchBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readRecentSearches() : []
  );

  // Sync recent searches across desktop/mobile inputs on focus
  const refreshRecent = useCallback(() => {
    setRecent(readRecentSearches());
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const query = cleanSearchKeyword(value);

  const suggestions = useMemo(() => {
    if (!query) {
      return {
        products: [] as Product[],
        categories: categories.filter((c) => c.is_active).slice(0, 6),
        total: 0,
      };
    }
    const { results } = searchProductsSmart(products, query);
    const matchedCats = matchCategoriesSmart(categories, query).slice(0, 4);
    return {
      products: results.slice(0, 6),
      categories: matchedCats,
      total: results.length,
    };
  }, [products, categories, query]);

  const commitSearch = useCallback(
    (keywordRaw: string) => {
      const cleaned = cleanSearchKeyword(keywordRaw);
      if (!cleaned) {
        setOpen(false);
        onSubmitSearch('');
        return;
      }
      setRecent(saveRecentSearch(cleaned));
      onChange(cleaned);
      setOpen(false);
      onSubmitSearch(cleaned);
      trackCustomerSearchNonBlocking(cleaned);
    },
    [onChange, onSubmitSearch]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    commitSearch(value);
  };

  const showDropdown =
    open &&
    (query.length > 0 || recent.length > 0 || suggestions.categories.length > 0);

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} role="search" className="relative flex items-center w-full">
        <label htmlFor={id} className="sr-only">
          Search products, brands, or categories
        </label>
        <Search
          className={`w-4 h-4 text-[#003B24]/50 absolute ${
            compact ? 'left-3' : 'left-3.5'
          } top-1/2 -translate-y-1/2 pointer-events-none`}
          aria-hidden="true"
        />
        <input
          id={id}
          type="search"
          autoComplete="off"
          value={value}
          onFocus={() => {
            refreshRecent();
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder={placeholder}
          className={`w-full ${
            compact ? 'h-9 pl-9 pr-20 text-sm' : 'h-10 pl-10 pr-24 text-sm'
          } bg-[#EAF7E8]/55 border border-[#003B24]/15 rounded-lg text-[#003B24] placeholder:text-[#003B24]/45 focus:bg-white focus:border-[#008A2E] focus:outline-none transition-colors`}
        />

        {value ? (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setOpen(true);
            }}
            aria-label="Clear search"
            className={`absolute ${
              compact ? 'right-12' : 'right-16'
            } top-1/2 -translate-y-1/2 p-1 rounded-full text-[#003B24]/50 hover:text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer`}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}

        <button
          type="submit"
          aria-label="Search products"
          className={`absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center ${
            compact ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-xs'
          } rounded-md bg-[#008A2E] text-white font-semibold hover:bg-[#003B24] transition-colors cursor-pointer`}
        >
          {compact ? <Search className="w-3.5 h-3.5" aria-hidden="true" /> : 'Search'}
        </button>
      </form>

      {showDropdown ? (
        <div
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 bg-white border border-[#003B24]/15 rounded-xl shadow-xl overflow-hidden max-h-[70vh] overflow-y-auto"
        >
          {/* Recent Searches (when input empty or short) */}
          {!query && recent.length > 0 ? (
            <div className="p-3 border-b border-[#003B24]/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#003B24]/60 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Recent Searches
                </span>
                <button
                  type="button"
                  onClick={() => setRecent(clearAllRecentSearches())}
                  className="text-[11px] font-medium text-[#003B24]/55 hover:text-red-600 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((item) => (
                  <div
                    key={item}
                    className="inline-flex items-center rounded-lg bg-[#EAF7E8] border border-[#003B24]/10 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => commitSearch(item)}
                      className="px-2.5 py-1 text-xs font-medium text-[#003B24] hover:text-[#008A2E] cursor-pointer"
                    >
                      {item}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecent(removeRecentSearch(item))}
                      aria-label={`Remove ${item} from recent searches`}
                      className="px-1.5 py-1 text-[#003B24]/45 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Instant Matching Product Suggestions */}
          {query ? (
            suggestions.products.length > 0 ? (
              <div className="p-2 border-b border-[#003B24]/10">
                <div className="px-2 py-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#003B24]/60">
                  <span>Matching Products ({suggestions.total})</span>
                  <button
                    type="button"
                    onClick={() => commitSearch(query)}
                    className="text-[#008A2E] hover:underline normal-case font-semibold cursor-pointer"
                  >
                    View all results
                  </button>
                </div>
                <div className="divide-y divide-[#003B24]/5">
                  {suggestions.products.map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        setRecent(saveRecentSearch(query));
                        trackCustomerSearchNonBlocking(query);
                        setOpen(false);
                        onSelectProduct(product);
                      }}
                      className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-[#EAF7E8]/70 text-left transition-colors cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#EAF7E8] shrink-0 border border-[#003B24]/10">
                        <ResilientImage
                          src={Array.isArray(product.images) ? product.images[0] || '' : ''}
                          alt={product.name}
                          className="w-full h-full object-cover"
                          fallbackLabel={product.name}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-semibold text-[#003B24] truncate">
                          {product.name}
                        </p>
                        <p className="text-[11px] text-[#003B24]/60 truncate">
                          {product.category_name || 'General'}
                        </p>
                      </div>
                      <span className="font-mono-num text-xs sm:text-sm font-bold text-[#008A2E] shrink-0">
                        {formatPrice(product.price, currencySymbol)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-4 text-center border-b border-[#003B24]/10 bg-[#EAF7E8]/25">
                <p className="text-sm font-semibold text-[#003B24]">
                  No Products Found
                </p>
                <p className="text-xs text-[#003B24]/65 mt-0.5">
                  “{query}” দিয়ে কোনো পণ্য পাওয়া যায়নি। অন্য নাম বা ক্যাটাগরি দিয়ে খুঁজুন।
                </p>
                <button
                  type="button"
                  onClick={() => commitSearch(query)}
                  className="mt-2.5 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
                >
                  Request / Search “{query}”
                </button>
              </div>
            )
          ) : null}

          {/* Suggested / Matching Categories */}
          {suggestions.categories.length > 0 ? (
            <div className="p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#003B24]/60 flex items-center gap-1.5 mb-2">
                <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                {query ? 'Matching Categories' : 'Browse Categories'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      if (query) {
                        setRecent(saveRecentSearch(query));
                        trackCustomerSearchNonBlocking(query);
                      }
                      setOpen(false);
                      onSelectCategory(cat.id);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#003B24]/15 text-[#003B24] hover:border-[#008A2E] hover:bg-[#EAF7E8] hover:text-[#008A2E] transition-colors cursor-pointer"
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
