import type { Category, Product } from '../types.ts';

/**
 * Normalize English and Bangla text consistently so searches work across
 * keyboard layouts (e.g. Precomposed vs decomposed Bangla nukta characters)
 * and mixed-case English input.
 */
export function normalizeSearchText(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    // Normalize common Bangla alternate codepoints
    .replace(/\u09AF\u09BC/g, '\u09DF') // য + ় -> য়
    .replace(/\u09A1\u09BC/g, '\u09DC') // ড + ় -> ড়
    .replace(/\u09A2\u09BC/g, '\u09DD') // ঢ + ় -> ঢ়
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanSearchKeyword(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Bilingual Bangla <-> English synonym groups so customers searching in Bangla
 * match English-named products and vice-versa.
 */
const BILINGUAL_SYNONYM_GROUPS: string[][] = [
  ['হুডি', 'hoodie', 'hoodies', 'sweatshirt', 'জ্যাকেট', 'jacket', 'শীত', 'winter'],
  ['টি-শার্ট', 'টিশার্ট', 'টি শার্ট', 't-shirt', 'tshirt', 'tee'],
  ['শার্ট', 'shirt', 'shirts'],
  ['প্যান্ট', 'pant', 'pants', 'trouser', 'জিন্স', 'jeans'],
  ['পাঞ্জাবি', 'panjabi', 'punjabi', 'kurta'],
  ['শাড়ি', 'শাড়ি', 'saree', 'sari'],
  ['জুতা', 'জুতো', 'shoe', 'shoes', 'sneaker', 'sneakers', 'footwear'],
  ['ব্যাগ', 'bag', 'bags', 'backpack', 'তলে', 'tote', 'wallet', 'ওয়ালেট', 'ওয়ালেট'],
  ['ঘড়ি', 'ঘড়ি', 'watch', 'watches', 'smartwatch'],
  ['ফোন', 'মোবাইল', 'phone', 'mobile', 'smartphone'],
  ['হেডফোন', 'headphone', 'headphones', 'earphone', 'earbuds', 'ইয়ারফোন', 'ইয়ারফোন'],
  ['চশমা', 'সঙ্গ্লাস', 'সানগ্লাস', 'sunglass', 'sunglasses', 'glasses'],
  ['ফেসওয়াশ', 'ফেসওয়াশ', 'face wash', 'facewash', 'cleanser', 'হলুদ', 'turmeric'],
  ['লোশন', 'lotion', 'body lotion', 'বডি লোশন'],
  ['ক্রিম', 'cream', 'moisturizer', 'ময়েশ্চারাইজার', 'ময়েশ্চারাইজার'],
  ['সানস্ক্রিন', 'sunscreen', 'sunblock', 'spf'],
  ['স্কিনকেয়ার', 'স্কিনকেয়ার', 'স্কিন কেয়ার', 'স্কিন কেয়ার', 'skin care', 'skincare', 'beauty', 'বিউটি'],
  ['শ্যাম্পু', 'shampoo', 'hair', 'চুল'],
  ['সাবান', 'soap', 'body wash'],
  ['তেল', 'oil', 'hair oil', 'serum', 'সিরাম'],
  ['পারফিউম', 'আতর', 'perfume', 'fragrance', 'attar', 'body spray'],
  ['বেবি', 'বাচ্চা', 'শিশু', 'baby', 'beby', 'kids', 'kid'],
  ['ফ্যাশন', 'fashion', 'clothing', 'পোশাক', 'জামা'],
  ['অফার', 'ডিসকাউন্ট', 'ছাড়', 'ছাড়', 'offer', 'sale', 'discount', 'combo', 'কম্বো'],
  ['কেটলি', 'kettle', 'mug', 'মগ', 'bottle', 'বোতল'],
  ['চার্জার', 'charger', 'cable', 'ক্যাবল', 'powerbank', 'পাওয়ার ব্যাংক', 'পাওয়ার ব্যাংক'],
];

function expandQueryTerms(normalizedQuery: string): string[] {
  const terms = new Set<string>();
  if (!normalizedQuery) return [];
  terms.add(normalizedQuery);

  const tokens = normalizedQuery.split(' ').filter((t) => t.length >= 1);
  for (const t of tokens) {
    terms.add(t);
  }

  for (const group of BILINGUAL_SYNONYM_GROUPS) {
    const normGroup = group.map((g) => normalizeSearchText(g));
    const hits = normGroup.some(
      (g) => normalizedQuery.includes(g) || tokens.includes(g)
    );
    if (hits) {
      for (const alt of normGroup) {
        terms.add(alt);
      }
    }
  }

  return Array.from(terms);
}

export interface ScoredProductMatch {
  product: Product;
  score: number;
}

export function searchProductsSmart(
  products: Product[],
  rawQuery: string,
  options: {
    categoryId?: number | null;
    sortBy?: 'featured' | 'price-asc' | 'price-desc';
  } = {}
): {
  results: Product[];
  matchedCategory: string;
  topProduct: Product | null;
} {
  const { categoryId = null, sortBy = 'featured' } = options;
  const scoped = products.filter((p) => {
    if (!p.is_active) return false;
    if (categoryId !== null && p.category_id !== categoryId) return false;
    return true;
  });

  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) {
    const sorted = [...scoped];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    return {
      results: sorted,
      matchedCategory: '',
      topProduct: sorted[0] || null,
    };
  }

  const tokens = qNorm.split(' ').filter((t) => t.length >= 1);
  const expandedTerms = expandQueryTerms(qNorm);

  const scored: ScoredProductMatch[] = [];

  for (const product of scoped) {
    const nameNorm = normalizeSearchText(product.name || '');
    const catNorm = normalizeSearchText(product.category_name || '');
    const slugNorm = normalizeSearchText((product.slug || '').replace(/-/g, ' '));
    const descNorm = normalizeSearchText(product.description || '');
    const detailsNorm = normalizeSearchText(
      Array.isArray(product.details) ? product.details.join(' ') : ''
    );
    const combined = `${nameNorm} ${catNorm} ${slugNorm} ${descNorm} ${detailsNorm}`;

    let score = 0;

    // Exact phrase matching (highest relevance)
    if (nameNorm === qNorm) score += 40;
    else if (nameNorm.startsWith(qNorm)) score += 26;
    else if (nameNorm.includes(qNorm)) score += 18;

    if (catNorm === qNorm) score += 20;
    else if (catNorm.includes(qNorm)) score += 12;

    if (slugNorm.includes(qNorm)) score += 10;
    if (detailsNorm.includes(qNorm)) score += 8;
    if (descNorm.includes(qNorm)) score += 6;

    // Multi-word token matching
    let matchedTokenCount = 0;
    for (const tok of tokens) {
      if (tok.length < 2 && tokens.length > 1) continue;
      if (nameNorm.includes(tok)) {
        score += 7;
        matchedTokenCount += 1;
      } else if (catNorm.includes(tok)) {
        score += 5;
        matchedTokenCount += 1;
      } else if (detailsNorm.includes(tok) || slugNorm.includes(tok)) {
        score += 4;
        matchedTokenCount += 1;
      } else if (descNorm.includes(tok)) {
        score += 2.5;
        matchedTokenCount += 1;
      }
    }

    // Bilingual synonym / alias boost
    if (score === 0) {
      for (const alt of expandedTerms) {
        if (alt === qNorm) continue;
        if (nameNorm.includes(alt)) score += 10;
        else if (catNorm.includes(alt)) score += 8;
        else if (detailsNorm.includes(alt) || descNorm.includes(alt)) score += 4;
      }
    } else if (matchedTokenCount === tokens.length && tokens.length > 1) {
      score += 8;
    }

    // Fallback check to ensure genuine partial match
    if (score > 0 && combined.length > 0) {
      if (product.is_featured) score += 0.5;
      scored.push({ product, score });
    }
  }

  if (sortBy === 'price-asc') {
    scored.sort((a, b) => a.product.price - b.product.price || b.score - a.score);
  } else if (sortBy === 'price-desc') {
    scored.sort((a, b) => b.product.price - a.product.price || b.score - a.score);
  } else {
    scored.sort((a, b) => b.score - a.score || b.product.id - a.product.id);
  }

  const results = scored.map((s) => s.product);
  const topProduct = scored[0]?.product || null;

  return {
    results,
    matchedCategory: topProduct?.category_name || '',
    topProduct,
  };
}

export function matchCategoriesSmart(
  categories: Category[],
  rawQuery: string
): Category[] {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return categories.filter((c) => c.is_active).slice(0, 6);

  const expanded = expandQueryTerms(qNorm);
  return categories.filter((c) => {
    if (!c.is_active) return false;
    const hay = normalizeSearchText(
      `${c.name || ''} ${(c.slug || '').replace(/-/g, ' ')} ${c.description || ''}`
    );
    return expanded.some((term) => hay.includes(term));
  });
}
