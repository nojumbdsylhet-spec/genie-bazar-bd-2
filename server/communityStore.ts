import crypto from 'crypto';
import type {
  AdminCommunityPayload,
  CommunityFeatureFlags,
  DailyNewsConfig,
  DailyPuzzleDay,
  DailyPuzzlePayload,
  DailyQuizDay,
  DailyQuizPayload,
  DailyQuizQuestion,
  NewsArticle,
  NewsSource,
  PublicDailyNewsPayload,
  PublicNewsArticle,
  PuzzleMathItem,
  PuzzleSudokuBoard,
  PuzzleWordItem,
} from '../src/types.ts';
import * as dataStore from './dataStore.ts';
import * as localDb from './db.ts';
import { getSupabaseAdmin, getSupabaseReader } from './supabaseClient.ts';

const RETENTION_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_NEWS_EXPIRY_HOURS = 24;

const EXT_KEYS = {
  flags: '_gb_ext_feature_flags_v1',
  quiz: '_gb_ext_daily_quiz_v1',
  puzzle: '_gb_ext_daily_puzzle_v1',
  news: '_gb_ext_daily_news_v1',
} as const;

export const DEFAULT_FEATURE_FLAGS: CommunityFeatureFlags = {
  prayer_times_enabled: true,
  daily_quiz_enabled: true,
  weather_update_enabled: true,
  puzzle_zone_enabled: true,
  daily_news_enabled: true,
};

interface QuizStoreState {
  days: DailyQuizDay[];
  customBank: DailyQuizQuestion[];
}

interface PuzzleStoreState {
  days: DailyPuzzleDay[];
}

interface NewsStoreState {
  config: DailyNewsConfig;
  sources: NewsSource[];
  articles: NewsArticle[];
  expiredKeys?: string[];
  seeded20BdV1?: boolean;
  migrated24hV1?: boolean;
  lastCollectedAt: string | null;
}

const DEFAULT_BD_NEWS_CHANNEL_SEEDS: Array<{ id: string; name: string; url: string }> = [
  { id: 'src-bd-01', name: 'প্রথম আলো (prothomalo.com)', url: 'https://www.prothomalo.com/feed' },
  { id: 'src-bd-02', name: 'বাংলাদেশ প্রতিদিন (bd-pratidin.com)', url: 'https://www.bd-pratidin.com' },
  { id: 'src-bd-03', name: 'যুগান্তর (jugantor.com)', url: 'https://www.jugantor.com' },
  { id: 'src-bd-04', name: 'কালের কণ্ঠ (kalerkantho.com)', url: 'https://www.kalerkantho.com' },
  { id: 'src-bd-05', name: 'সমকাল (samakal.com)', url: 'https://samakal.com' },
  { id: 'src-bd-06', name: 'ইত্তেফাক (ittefaq.com.bd)', url: 'https://www.ittefaq.com.bd' },
  { id: 'src-bd-07', name: 'জনকণ্ঠ (dailyjanakantha.com)', url: 'https://www.dailyjanakantha.com/rss/rss.xml' },
  { id: 'src-bd-08', name: 'দৈনিক ইনকিলাব (dailyinqilab.com)', url: 'https://www.dailyinqilab.com' },
  { id: 'src-bd-09', name: 'যায়যায়দিন (jaijaidinbd.com)', url: 'https://www.jaijaidinbd.com' },
  { id: 'src-bd-10', name: 'নয়া দিগন্ত (dailynayadiganta.com)', url: 'https://www.dailynayadiganta.com' },
  { id: 'src-bd-11', name: 'ঢাকা পোস্ট (dhakapost.com)', url: 'https://www.dhakapost.com/rss/rss.xml' },
  { id: 'src-bd-12', name: 'বাংলা ট্রিবিউন (banglatribune.com)', url: 'https://www.banglatribune.com' },
  { id: 'src-bd-13', name: 'জাগো নিউজ ২৪ (jagonews24.com)', url: 'https://www.jagonews24.com/rss/rss.xml' },
  { id: 'src-bd-14', name: 'বার্তা২৪ (barta24.com)', url: 'https://barta24.com' },
  { id: 'src-bd-15', name: 'রাইজিংবিডি (risingbd.com)', url: 'https://www.risingbd.com' },
  { id: 'src-bd-16', name: 'ঢাকা টাইমস (dhakatimes24.com)', url: 'https://www.dhakatimes24.com' },
  { id: 'src-bd-17', name: 'দ্য ডেইলি স্টার (thedailystar.net)', url: 'https://www.thedailystar.net/rss.xml' },
  { id: 'src-bd-18', name: 'বিডিনিউজ টোয়েন্টিফোর (bdnews24.com)', url: 'https://bdnews24.com' },
  { id: 'src-bd-19', name: 'নিউজ২৪ (news24bd.tv)', url: 'https://www.news24bd.tv/rss.xml' },
  { id: 'src-bd-20', name: 'সময় নিউজ (somoynews.tv)', url: 'https://www.somoynews.tv' },
];

const DEFAULT_NEWS_STATE: NewsStoreState = {
  config: {
    auto_collect: true,
    auto_publish_verified: true,
    expiry_hours: DEFAULT_NEWS_EXPIRY_HOURS,
    archive_retention_days: 0,
  },
  sources: [],
  articles: [],
  expiredKeys: [],
  seeded20BdV1: false,
  migrated24hV1: true,
  lastCollectedAt: null,
};

// ================= STORAGE ADAPTER (ADDITIVE, ZERO SCHEMA CHANGES) =================

async function readExtJson<T>(key: string, fallback: T): Promise<T> {
  try {
    if (await dataStore.canUseSupabase()) {
      const client = getSupabaseReader();
      const { data, error } = await client
        .from('store_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle();
      if (!error && data?.value) {
        return JSON.parse(String(data.value)) as T;
      }
      return fallback;
    }

    await localDb.syncDbBeforeRead();
    const row = localDb
      .getDb()
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get(key) as { value: string } | undefined;
    if (row?.value) {
      return JSON.parse(row.value) as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

async function writeExtJson<T>(key: string, value: T): Promise<void> {
  if (key === EXT_KEYS.news || key === EXT_KEYS.flags) {
    newsPublicCache = null;
  }
  const serialized = JSON.stringify(value);
  if (await dataStore.canUseSupabase()) {
    const client = getSupabaseAdmin();
    const { error } = await client.from('store_settings').upsert(
      { key, value: serialized, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
    if (error) throw new Error(error.message);
    return;
  }

  localDb
    .getDb()
    .prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    .run(key, serialized);
  await localDb.persistDbAfterWrite();
}

// ================= DATE & DETERMINISTIC SEED HELPERS =================

function getBdDateKey(offsetDays = 0): string {
  const bdMs = Date.now() + 6 * 60 * 60 * 1000 + offsetDays * DAY_MS;
  return new Date(bdMs).toISOString().slice(0, 10);
}

function daysBetweenDateKeys(olderKey: string, newerKey: string): number {
  const t1 = Date.parse(`${olderKey}T00:00:00Z`);
  const t2 = Date.parse(`${newerKey}T00:00:00Z`);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 999;
  return Math.floor((t2 - t1) / DAY_MS);
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seedStr: string): () => number {
  let s = hashSeed(seedStr) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ================= FEATURE FLAGS =================

export async function getFeatureFlags(): Promise<CommunityFeatureFlags> {
  const stored = await readExtJson<Partial<CommunityFeatureFlags>>(
    EXT_KEYS.flags,
    DEFAULT_FEATURE_FLAGS
  );
  return {
    prayer_times_enabled: stored.prayer_times_enabled !== false,
    daily_quiz_enabled: stored.daily_quiz_enabled !== false,
    weather_update_enabled: stored.weather_update_enabled !== false,
    puzzle_zone_enabled: stored.puzzle_zone_enabled !== false,
    daily_news_enabled: stored.daily_news_enabled !== false,
  };
}

export async function updateFeatureFlags(
  updates: Partial<CommunityFeatureFlags>
): Promise<CommunityFeatureFlags> {
  const current = await getFeatureFlags();
  const next: CommunityFeatureFlags = {
    prayer_times_enabled:
      updates.prayer_times_enabled !== undefined
        ? Boolean(updates.prayer_times_enabled)
        : current.prayer_times_enabled,
    daily_quiz_enabled:
      updates.daily_quiz_enabled !== undefined
        ? Boolean(updates.daily_quiz_enabled)
        : current.daily_quiz_enabled,
    weather_update_enabled:
      updates.weather_update_enabled !== undefined
        ? Boolean(updates.weather_update_enabled)
        : current.weather_update_enabled,
    puzzle_zone_enabled:
      updates.puzzle_zone_enabled !== undefined
        ? Boolean(updates.puzzle_zone_enabled)
        : current.puzzle_zone_enabled,
    daily_news_enabled:
      updates.daily_news_enabled !== undefined
        ? Boolean(updates.daily_news_enabled)
        : current.daily_news_enabled,
  };
  await writeExtJson(EXT_KEYS.flags, next);
  return next;
}

// ================= DAILY QUIZ (ISLAMIC & GENERAL KNOWLEDGE) =================

const CURATED_QUIZ_BANK: Array<Omit<DailyQuizQuestion, 'id'>> = [
  {
    category: 'Islamic',
    question: 'পবিত্র কুরআন শরীফে মোট কতটি সূরা রয়েছে?',
    options: ['১১০টি', '১১৪টি', '১২০টি', '১০৪টি'],
    correctIndex: 1,
    explanation: 'পবিত্র কুরআন মাজিদে মোট ১১৪টি সূরা রয়েছে।',
  },
  {
    category: 'Islamic',
    question: 'ইসলামের প্রথম খলিফা কে ছিলেন?',
    options: [
      'হযরত উমর (রা.)',
      'হযরত আবু বকর সিদ্দিক (রা.)',
      'হযরত উসমান (রা.)',
      'হযরত আলী (রা.)',
    ],
    correctIndex: 1,
    explanation: 'হযরত আবু বকর সিদ্দিক (রা.) ছিলেন ইসলামের প্রথম খলিফা।',
  },
  {
    category: 'Islamic',
    question: 'কুরআনের কোন সূরাকে "কুরআনের হৃদয়" (Heart of the Quran) বলা হয়?',
    options: ['সূরা ফাতিহা', 'সূরা ইয়াসিন', 'সূরা মুলক', 'সূরা আর-রহমান'],
    correctIndex: 1,
    explanation: 'হাদিস ও ইসলামী ঐতিহ্য অনুযায়ী সূরা ইয়াসিনকে কুরআনের হৃদয় বলা হয়।',
  },
  {
    category: 'Islamic',
    question: 'ইসলামে দৈনিক ফরজ নামাজ কত ওয়াক্ত?',
    options: ['৩ ওয়াক্ত', '৪ ওয়াক্ত', '৫ ওয়াক্ত', '৬ ওয়াক্ত'],
    correctIndex: 2,
    explanation: 'প্রতিদিন ফজর, যোহর, আসর, মাগরিব ও ইশা — মোট ৫ ওয়াক্ত নামাজ ফরজ।',
  },
  {
    category: 'Islamic',
    question: 'হিজরি সনের প্রথম মাস কোনটি?',
    options: ['সফর', 'রমজান', 'মুহররম', 'রবিউল আউয়াল'],
    correctIndex: 2,
    explanation: 'ইসলামী হিজরি ক্যালেন্ডারের প্রথম মাস হলো মুহররম।',
  },
  {
    category: 'Islamic',
    question: 'পবিত্র কুরআনের সবচেয়ে দীর্ঘ সূরা কোনটি?',
    options: ['সূরা আলে ইমরান', 'সূরা বাকারা', 'সূরা নিসা', 'সূরা মায়িদাহ'],
    correctIndex: 1,
    explanation: '২৮৬ আয়াতবিশিষ্ট সূরা আল-বাকারা কুরআনের দীর্ঘতম সূরা।',
  },
  {
    category: 'Islamic',
    question: 'লাইলাতুল কদর কোন মাসে আসে?',
    options: ['শাবান', 'রমজান', 'জিলহজ্জ', 'মুহররম'],
    correctIndex: 1,
    explanation: 'মহিমান্বিত লাইলাতুল কদর পবিত্র রমজান মাসের শেষ দশকে আসে।',
  },
  {
    category: 'Islamic',
    question: 'ইসলামের পঞ্চস্তম্ভের মধ্যে যাকাত কততম স্তম্ভ?',
    options: ['দ্বিতীয়', 'তৃতীয়', 'চতুর্থ', 'পঞ্চম'],
    correctIndex: 1,
    explanation: 'কালেমা ও সালাতের পর যাকাত ইসলামের তৃতীয় মূল স্তম্ভ।',
  },
  {
    category: 'Islamic',
    question: 'পবিত্র কাবা শরীফ কোন শহরে অবস্থিত?',
    options: ['মদিনা', 'মক্কা', 'জেরুজালেম', 'তায়েফ'],
    correctIndex: 1,
    explanation: 'মসজিদুল হারাম ও কাবা শরীফ সৌদি আরবের মক্কা নগরীতে অবস্থিত।',
  },
  {
    category: 'Islamic',
    question: 'হযরত মুহাম্মদ (সা.)-এর ওপর সর্বপ্রথম কোন সূরার প্রথম ৫ আয়াত নাজিল হয়?',
    options: ['সূরা ফাতিহা', 'সূরা আলাক', 'সূরা মুদ্দাসসির', 'সূরা ইখলাস'],
    correctIndex: 1,
    explanation: 'হেরা গুহায় সর্বপ্রথম সূরা আল-আলাকের প্রথম ৫টি আয়াত নাজিল হয়।',
  },
  {
    category: 'Islamic',
    question: 'কোন সূরায় দুবার "বিসমিল্লাহির রাহমানির রাহিম" এসেছে?',
    options: ['সূরা তাওবা', 'সূরা নামল', 'সূরা কাহাফ', 'সূরা ফুরকান'],
    correctIndex: 1,
    explanation: 'সূরা আন-নামলের শুরুতে এবং ৩০ নম্বর আয়াতে মোট দুবার বিসমিল্লাহ রয়েছে।',
  },
  {
    category: 'Islamic',
    question: 'মসজিদে নববী কোন শহরে অবস্থিত?',
    options: ['মক্কা', 'মদিনা', 'দামেস্ক', 'বাগদাদ'],
    correctIndex: 1,
    explanation: 'নবী করীম (সা.) নির্মিত মসজিদে নববী মদিনায় অবস্থিত।',
  },
  {
    category: 'General Knowledge',
    question: 'বাংলাদেশের দীর্ঘতম নদীর নাম কী?',
    options: ['পদ্মা', 'মেঘনা', 'যমুনা', 'সুরমা'],
    correctIndex: 1,
    explanation: 'মেঘনা বাংলাদেশের দীর্ঘতম ও প্রশস্ততম নদী।',
  },
  {
    category: 'General Knowledge',
    question: 'সূর্য থেকে পৃথিবীতে আলো আসতে আনুমানিক কত সময় লাগে?',
    options: ['প্রায় ২ মিনিট', 'প্রায় ৮ মিনিট ২০ সেকেন্ড', 'প্রায় ১৫ মিনিট', 'প্রায় ১ ঘণ্টা'],
    correctIndex: 1,
    explanation: 'সূর্য থেকে পৃথিবীতে আলো পৌঁছাতে প্রায় ৮ মিনিট ২০ সেকেন্ড সময় লাগে।',
  },
  {
    category: 'General Knowledge',
    question: 'বিশ্বের বৃহত্তম মহাসাগর কোনটি?',
    options: ['আটলান্টিক মহাসাগর', 'ভারত মহাসাগর', 'প্রশান্ত মহাসাগর', 'আর্কটিক মহাসাগর'],
    correctIndex: 2,
    explanation: 'প্রশান্ত মহাসাগর পৃথিবীর বৃহত্তম ও গভীরতম মহাসাগর।',
  },
  {
    category: 'General Knowledge',
    question: 'মানবদেহের সবচেয়ে বড় অভ্যন্তরীণ অঙ্গ (Organ) কোনটি?',
    options: ['হৃৎপিণ্ড', 'যকৃৎ (Liver)', 'ফুসফুস', 'বৃক্ক (Kidney)'],
    correctIndex: 1,
    explanation: 'যকৃৎ বা লিভার মানবদেহের সবচেয়ে বড় অভ্যন্তরীণ অঙ্গ।',
  },
  {
    category: 'General Knowledge',
    question: 'জাপানের মুদ্রার নাম কী?',
    options: ['ইউয়ান', 'ওন', 'ইয়েন', 'রিঙ্গিত'],
    correctIndex: 2,
    explanation: 'জাপানের জাতীয় মুদ্রার নাম ইয়েন (JPY)।',
  },
  {
    category: 'General Knowledge',
    question: 'পৃথিবীর বায়ুমণ্ডলে সবচেয়ে বেশি পরিমাণে কোন গ্যাস থাকে?',
    options: ['অক্সিজেন', 'নাইট্রোজেন', 'কার্বন ডাই-অক্সাইড', 'আর্গন'],
    correctIndex: 1,
    explanation: 'পৃথিবীর বায়ুমণ্ডলের প্রায় ৭৮% হলো নাইট্রোজেন গ্যাস।',
  },
  {
    category: 'General Knowledge',
    question: 'বাংলাদেশের জাতীয় ফুলের বৈজ্ঞানিক নাম কী?',
    options: ['Nymphaea nouchali', 'Nelumbo nucifera', 'Mangifera indica', 'Artocarpus heterophyllus'],
    correctIndex: 0,
    explanation: 'বাংলাদেশের জাতীয় ফুল শাপলার বৈজ্ঞানিক নাম Nymphaea nouchali।',
  },
  {
    category: 'General Knowledge',
    question: 'আন্তর্জাতিক মাতৃভাষা দিবস প্রতি বছর কবে পালিত হয়?',
    options: ['১৬ ডিসেম্বর', '২১ ফেব্রুয়ারি', '২৬ মার্চ', '৮ মার্চ'],
    correctIndex: 1,
    explanation: '১৯৫২ সালের ভাষা আন্দোলনের স্মরণে ২১ ফেব্রুয়ারি আন্তর্জাতিক মাতৃভাষা দিবস পালিত হয়।',
  },
  {
    category: 'General Knowledge',
    question: 'কম্পিউটারের মস্তিষ্ক (Brain of Computer) কাকে বলা হয়?',
    options: ['RAM', 'CPU', 'Hard Disk', 'Monitor'],
    correctIndex: 1,
    explanation: 'সেন্ট্রাল প্রসেসিং ইউনিট (CPU)-কে কম্পিউটারের মস্তিষ্ক বলা হয়।',
  },
  {
    category: 'General Knowledge',
    question: 'বিশ্বের সর্বোচ্চ পর্বতশৃঙ্গ মাউন্ট এভারেস্ট কোন দেশে অবস্থিত?',
    options: ['ভারত ও ভুটান', 'নেপাল ও চীন (তিব্বত)', 'পাকিস্তান', 'মিয়ানমার'],
    correctIndex: 1,
    explanation: 'মাউন্ট এভারেস্ট নেপাল ও চীনের তিব্বত সীমান্তে অবস্থিত।',
  },
  {
    category: 'General Knowledge',
    question: 'জলের রাসায়নিক সংকেত (Chemical Formula) কোনটি?',
    options: ['CO₂', 'H₂O', 'NaCl', 'O₂'],
    correctIndex: 1,
    explanation: 'বিশুদ্ধ পানির রাসায়নিক সংকেত হলো H₂O।',
  },
  {
    category: 'General Knowledge',
    question: 'সৌরজগতের সবচেয়ে বড় গ্রহের নাম কী?',
    options: ['শনি', 'বৃহস্পতি', 'মঙ্গল', 'নেপচুন'],
    correctIndex: 1,
    explanation: 'বৃহস্পতি (Jupiter) সৌরজগতের বৃহত্তম গ্রহ।',
  },
];

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchOpenTriviaQuestions(count = 2): Promise<DailyQuizQuestion[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://opentdb.com/api.php?amount=${count}&category=9&type=multiple`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      response_code?: number;
      results?: Array<{
        question: string;
        correct_answer: string;
        incorrect_answers: string[];
      }>;
    };
    if (data.response_code !== 0 || !Array.isArray(data.results)) return [];

    return data.results.map((item, idx) => {
      const correct = decodeHtmlEntities(item.correct_answer);
      const opts = [correct, ...item.incorrect_answers.map(decodeHtmlEntities)].sort(
        () => Math.random() - 0.5
      );
      return {
        id: `otdb-${Date.now()}-${idx}`,
        category: 'General Knowledge',
        question: decodeHtmlEntities(item.question),
        options: opts,
        correctIndex: opts.indexOf(correct),
        explanation: `Correct Answer: ${correct}`,
      };
    });
  } catch {
    return [];
  }
}

async function buildDailyQuizForDate(
  dateKey: string,
  customBank: DailyQuizQuestion[]
): Promise<DailyQuizDay> {
  const rng = makeRng(`quiz-${dateKey}`);
  const islamic = CURATED_QUIZ_BANK.filter((q) => q.category === 'Islamic');
  const gk = CURATED_QUIZ_BANK.filter((q) => q.category === 'General Knowledge');

  const pick = <T,>(arr: T[], n: number): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, n);
  };

  const chosenIslamic = pick(islamic, 4).map((q, i) => ({
    ...q,
    id: `${dateKey}-isl-${i}`,
  }));
  const chosenGk = pick(gk, 3).map((q, i) => ({
    ...q,
    id: `${dateKey}-gk-${i}`,
  }));

  const liveTrivia = await fetchOpenTriviaQuestions(2);
  const customToday = customBank.slice(0, 2);

  const questions = [...chosenIslamic, ...chosenGk, ...liveTrivia, ...customToday];
  return {
    date: dateKey,
    publishedAt: new Date().toISOString(),
    questions,
    sourceNote:
      liveTrivia.length > 0
        ? 'Islamic & General Knowledge Bank + Live Open Trivia DB'
        : 'Curated Islamic & General Knowledge Bank',
  };
}

function pruneQuizDays(days: DailyQuizDay[], todayKey: string): DailyQuizDay[] {
  return days
    .filter((d) => {
      const age = daysBetweenDateKeys(d.date, todayKey);
      return age >= 0 && age <= RETENTION_DAYS;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function getDailyQuizPublic(forceRefreshToday = false): Promise<DailyQuizPayload> {
  const flags = await getFeatureFlags();
  const todayKey = getBdDateKey(0);
  const state = await readExtJson<QuizStoreState>(EXT_KEYS.quiz, {
    days: [],
    customBank: [],
  });

  let days = pruneQuizDays(state.days || [], todayKey);
  let today = days.find((d) => d.date === todayKey);

  if (!today || forceRefreshToday) {
    today = await buildDailyQuizForDate(todayKey, state.customBank || []);
    days = pruneQuizDays([today, ...days.filter((d) => d.date !== todayKey)], todayKey);
    await writeExtJson<QuizStoreState>(EXT_KEYS.quiz, {
      days,
      customBank: state.customBank || [],
    });
  } else if (days.length !== (state.days || []).length) {
    await writeExtJson<QuizStoreState>(EXT_KEYS.quiz, {
      days,
      customBank: state.customBank || [],
    });
  }

  return {
    enabled: flags.daily_quiz_enabled,
    today,
    archive: days.filter((d) => d.date !== todayKey),
    retentionDays: RETENTION_DAYS,
  };
}

export async function addCustomQuizQuestion(
  q: Omit<DailyQuizQuestion, 'id'>
): Promise<DailyQuizPayload> {
  const state = await readExtJson<QuizStoreState>(EXT_KEYS.quiz, {
    days: [],
    customBank: [],
  });
  const entry: DailyQuizQuestion = {
    ...q,
    id: `custom-${crypto.randomUUID().slice(0, 8)}`,
  };
  const customBank = [entry, ...(state.customBank || [])].slice(0, 20);
  const todayKey = getBdDateKey(0);
  const updatedDays = (state.days || []).map((d) =>
    d.date === todayKey ? { ...d, questions: [...d.questions, entry] } : d
  );
  await writeExtJson<QuizStoreState>(EXT_KEYS.quiz, {
    days: pruneQuizDays(updatedDays, todayKey),
    customBank,
  });
  return getDailyQuizPublic(false);
}

export async function cleanupOldQuizzes(): Promise<DailyQuizPayload> {
  const todayKey = getBdDateKey(0);
  const state = await readExtJson<QuizStoreState>(EXT_KEYS.quiz, {
    days: [],
    customBank: [],
  });
  const days = pruneQuizDays(state.days || [], todayKey);
  await writeExtJson<QuizStoreState>(EXT_KEYS.quiz, {
    days,
    customBank: state.customBank || [],
  });
  return getDailyQuizPublic(false);
}

// ================= DAILY PUZZLE ZONE (PUZZLE, SUDOKU & MATH) =================

function generateDailySudoku6x6(dateKey: string): PuzzleSudokuBoard {
  const rng = makeRng(`sudoku-${dateKey}`);
  // Valid base 6x6 Sudoku (2 rows x 3 cols sub-blocks)
  const base = [
    [1, 2, 3, 4, 5, 6],
    [4, 5, 6, 1, 2, 3],
    [2, 3, 1, 5, 6, 4],
    [5, 6, 4, 2, 3, 1],
    [3, 1, 2, 6, 4, 5],
    [6, 4, 5, 3, 1, 2],
  ];

  // Permute digits 1..6
  const digits = [1, 2, 3, 4, 5, 6];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  const mapDigit = (v: number) => digits[v - 1];
  const grid = base.map((row) => row.map(mapDigit));

  // Swap rows inside 2-row bands [0,1], [2,3], [4,5]
  for (const b of [0, 2, 4]) {
    if (rng() > 0.5) {
      [grid[b], grid[b + 1]] = [grid[b + 1], grid[b]];
    }
  }
  // Swap bands
  const bands = [0, 1, 2];
  for (let i = bands.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bands[i], bands[j]] = [bands[j], bands[i]];
  }
  const solution = bands.flatMap((b) => [grid[b * 2], grid[b * 2 + 1]]);

  const given = solution.map((row) => [...row]);
  // Blank out 18 cells deterministically
  const coords: Array<[number, number]> = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) coords.push([r, c]);
  }
  for (let i = coords.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [coords[i], coords[j]] = [coords[j], coords[i]];
  }
  for (let k = 0; k < 18; k++) {
    const [r, c] = coords[k];
    given[r][c] = 0;
  }

  return { size: 6, given, solution };
}

function generateDailyMath(dateKey: string): PuzzleMathItem[] {
  const rng = makeRng(`math-${dateKey}`);
  const rInt = (min: number, max: number) =>
    Math.floor(rng() * (max - min + 1)) + min;

  const a1 = rInt(14, 48);
  const b1 = rInt(12, 39);
  const a2 = rInt(6, 14);
  const b2 = rInt(7, 15);
  const c2 = rInt(5, 22);
  const pct = [10, 20, 25, 50][rInt(0, 3)];
  const baseAmt = rInt(2, 9) * 100;
  const seqStart = rInt(3, 9);
  const seqStep = rInt(4, 9);
  const eqX = rInt(4, 15);
  const eqCoef = rInt(2, 5);
  const eqAdd = rInt(5, 18);
  const eqTotal = eqCoef * eqX + eqAdd;

  return [
    {
      id: `${dateKey}-m1`,
      prompt: `${a1} + ${b1} = ?`,
      answer: a1 + b1,
      hint: 'Add tens first, then units.',
    },
    {
      id: `${dateKey}-m2`,
      prompt: `(${a2} × ${b2}) + ${c2} = ?`,
      answer: a2 * b2 + c2,
      hint: 'Multiply inside parentheses before adding.',
    },
    {
      id: `${dateKey}-m3`,
      prompt: `What is ${pct}% of ${baseAmt}?`,
      answer: Math.round((pct / 100) * baseAmt),
      hint: `${pct}% = ${pct}/100 × ${baseAmt}.`,
    },
    {
      id: `${dateKey}-m4`,
      prompt: `Next number in sequence: ${seqStart}, ${seqStart + seqStep}, ${seqStart + seqStep * 2}, ${seqStart + seqStep * 3}, ?`,
      answer: seqStart + seqStep * 4,
      hint: `Each step increases by ${seqStep}.`,
    },
    {
      id: `${dateKey}-m5`,
      prompt: `Solve for x: ${eqCoef}x + ${eqAdd} = ${eqTotal}`,
      answer: eqX,
      hint: `Subtract ${eqAdd} from ${eqTotal}, then divide by ${eqCoef}.`,
    },
  ];
}

const DAILY_WORD_POOL: Array<{ answer: string; category: string; hint: string }> = [
  { answer: 'QURAN', category: 'Islamic', hint: 'Holy Book of Islam' },
  { answer: 'SALAH', category: 'Islamic', hint: 'Five daily prayers' },
  { answer: 'ZAKAT', category: 'Islamic', hint: 'Charity pillar of Islam' },
  { answer: 'MAKKAH', category: 'Islamic', hint: 'City of the Kaaba' },
  { answer: 'GENIE', category: 'Shopping', hint: 'First word of this store' },
  { answer: 'MARKET', category: 'Shopping', hint: 'Place where goods are bought' },
  { answer: 'DELIVER', category: 'Shopping', hint: 'Bringing an order to your door' },
  { answer: 'SYLHET', category: 'Geography', hint: 'Tea-garden division in Bangladesh' },
  { answer: 'DHAKA', category: 'Geography', hint: 'Capital city of Bangladesh' },
  { answer: 'RIVER', category: 'Nature', hint: 'Flowing freshwater stream' },
  { answer: 'PLANET', category: 'Science', hint: 'Earth is one orbiting the Sun' },
  { answer: 'ORBIT', category: 'Science', hint: 'Curved path around a star' },
  { answer: 'LOGIC', category: 'Brain', hint: 'Reasoning used to solve puzzles' },
  { answer: 'NUMBER', category: 'Math', hint: 'Used in counting and Sudoku' },
  { answer: 'RAINBOW', category: 'Weather', hint: 'Seven colors after rain' },
];

function generateDailyWords(dateKey: string): PuzzleWordItem[] {
  const rng = makeRng(`words-${dateKey}`);
  const copy = [...DAILY_WORD_POOL];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 4).map((item, idx) => {
    const chars = item.answer.split('');
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const scrambled =
      chars.join('') === item.answer
        ? chars.slice().reverse().join('')
        : chars.join('');
    return {
      id: `${dateKey}-w-${idx}`,
      scrambled,
      answer: item.answer,
      category: item.category,
      hint: item.hint,
    };
  });
}

function buildDailyPuzzleForDate(dateKey: string): DailyPuzzleDay {
  return {
    date: dateKey,
    publishedAt: new Date().toISOString(),
    sudoku: generateDailySudoku6x6(dateKey),
    math: generateDailyMath(dateKey),
    wordPuzzle: generateDailyWords(dateKey),
  };
}

function prunePuzzleDays(days: DailyPuzzleDay[], todayKey: string): DailyPuzzleDay[] {
  return days
    .filter((d) => {
      const age = daysBetweenDateKeys(d.date, todayKey);
      return age >= 0 && age <= RETENTION_DAYS;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export async function getDailyPuzzlePublic(): Promise<DailyPuzzlePayload> {
  const flags = await getFeatureFlags();
  const todayKey = getBdDateKey(0);
  const state = await readExtJson<PuzzleStoreState>(EXT_KEYS.puzzle, { days: [] });

  let days = prunePuzzleDays(state.days || [], todayKey);
  let today = days.find((d) => d.date === todayKey);

  if (!today) {
    today = buildDailyPuzzleForDate(todayKey);
    days = prunePuzzleDays([today, ...days], todayKey);
    await writeExtJson<PuzzleStoreState>(EXT_KEYS.puzzle, { days });
  } else if (days.length !== (state.days || []).length) {
    await writeExtJson<PuzzleStoreState>(EXT_KEYS.puzzle, { days });
  }

  return {
    enabled: flags.puzzle_zone_enabled,
    today,
    archive: days.filter((d) => d.date !== todayKey),
    retentionDays: RETENTION_DAYS,
  };
}

export async function cleanupOldPuzzles(): Promise<DailyPuzzlePayload> {
  const todayKey = getBdDateKey(0);
  const state = await readExtJson<PuzzleStoreState>(EXT_KEYS.puzzle, { days: [] });
  const days = prunePuzzleDays(state.days || [], todayKey);
  await writeExtJson<PuzzleStoreState>(EXT_KEYS.puzzle, { days });
  return getDailyPuzzlePublic();
}

// ================= DAILY NEWS (APPROVED SOURCES + VERIFY + ARCHIVE + 3-DAY DELETE) =================

export function validatePublicNewsUrl(raw: string): { ok: true; url: string; host: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { ok: false, error: 'Please enter a valid https:// news website or RSS feed URL.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return { ok: false, error: 'Private or local network URLs are not permitted.' };
  }
  return { ok: true, url: parsed.toString(), host };
}

function normalizeRootHost(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

async function ensureNewsSeeded(rawState: NewsStoreState): Promise<NewsStoreState> {
  let state: NewsStoreState = {
    config: {
      auto_collect: rawState.config?.auto_collect ?? true,
      auto_publish_verified: rawState.config?.auto_publish_verified ?? true,
      expiry_hours: Math.min(24, Math.max(1, Number(rawState.config?.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS)),
      archive_retention_days: 0,
    },
    sources: Array.isArray(rawState.sources) ? rawState.sources : [],
    articles: Array.isArray(rawState.articles) ? rawState.articles : [],
    expiredKeys: Array.isArray(rawState.expiredKeys) ? rawState.expiredKeys : [],
    seeded20BdV1: Boolean(rawState.seeded20BdV1),
    migrated24hV1: Boolean(rawState.migrated24hV1),
    lastCollectedAt: rawState.lastCollectedAt || null,
  };

  let changed = false;
  if (!state.seeded20BdV1) {
    const existingHosts = new Set(state.sources.map((s) => normalizeRootHost(s.url)).filter(Boolean));
    const nowIso = new Date().toISOString();
    const additions: NewsSource[] = [];

    for (const seed of DEFAULT_BD_NEWS_CHANNEL_SEEDS) {
      const seedHost = normalizeRootHost(seed.url);
      if (seedHost && !existingHosts.has(seedHost)) {
        existingHosts.add(seedHost);
        additions.push({
          id: seed.id,
          name: seed.name,
          url: seed.url,
          trusted: true,
          is_active: true,
          last_checked_at: null,
          last_status: 'pending',
          last_message: 'Added news channel — click Collect & Verify News Now.',
          created_at: nowIso,
        });
      }
    }

    state = {
      ...state,
      config: {
        ...state.config,
        expiry_hours: DEFAULT_NEWS_EXPIRY_HOURS,
        archive_retention_days: 0,
      },
      sources: [...state.sources, ...additions],
      seeded20BdV1: true,
    };
    changed = true;
  }

  if (!state.migrated24hV1) {
    const targetHours = DEFAULT_NEWS_EXPIRY_HOURS;
    const expiryMs = targetHours * 60 * 60 * 1000;
    const nowMs = Date.now();
    const updatedArticles = state.articles.map((a) => {
      if (a.status === 'archived') return a;
      const pubMs = Date.parse(a.published_at);
      const colMs = Date.parse(a.collected_at);
      const anchor = !Number.isNaN(pubMs)
        ? Math.min(pubMs, nowMs)
        : !Number.isNaN(colMs)
        ? colMs
        : nowMs;
      return {
        ...a,
        expires_at: new Date(anchor + expiryMs).toISOString(),
      };
    });

    state = {
      ...state,
      config: {
        ...state.config,
        expiry_hours: targetHours,
        archive_retention_days: 0,
      },
      articles: updatedArticles,
      migrated24hV1: true,
    };
    changed = true;
  }

  if (changed) {
    await writeExtJson(EXT_KEYS.news, state);
  }
  return state;
}

function runNewsLifecycle(state: NewsStoreState): { state: NewsStoreState; changed: boolean } {
  const now = Date.now();
  const expiryHours = Math.min(24, Math.max(1, Number(state.config.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS));
  const expiryMs = expiryHours * 60 * 60 * 1000;
  let changed = false;
  const kept: NewsArticle[] = [];
  const expiredSet = new Set<string>(state.expiredKeys || []);

  const markExpired = (item: NewsArticle) => {
    if (item.link) {
      expiredSet.add(item.link.toLowerCase());
    }
    changed = true;
  };

  for (const item of state.articles) {
    // No public or persistent archive — expired posts are permanently deleted
    if (item.status === 'archived') {
      markExpired(item);
      continue;
    }

    const expMs = Date.parse(item.expires_at);
    const pubMs = Date.parse(item.published_at);
    const colMs = Date.parse(item.collected_at);

    if (item.status === 'published') {
      const pastExpiry = !Number.isNaN(expMs) && now >= expMs;
      const pastWindowSinceCollected = !Number.isNaN(colMs) && now - colMs >= expiryMs;
      const pastWindowSincePublished = !Number.isNaN(pubMs) && now - pubMs >= expiryMs;
      if (pastExpiry || pastWindowSinceCollected || pastWindowSincePublished) {
        markExpired(item);
        continue;
      }
      kept.push(item);
      continue;
    }

    // Pending items older than the expiry window are deleted automatically
    if (
      (!Number.isNaN(colMs) && now - colMs >= expiryMs) ||
      (!Number.isNaN(pubMs) && now - pubMs >= expiryMs)
    ) {
      markExpired(item);
      continue;
    }
    kept.push(item);
  }

  const trimmedExpiredKeys = Array.from(expiredSet).slice(-600);
  if (trimmedExpiredKeys.length !== (state.expiredKeys || []).length) {
    changed = true;
  }

  return {
    state: { ...state, articles: kept, expiredKeys: trimmedExpiredKeys },
    changed,
  };
}

function cleanArticleText(raw: string, sourceName: string, sourceHost: string, preserveParagraphs: boolean): string {
  if (!raw) return '';
  let text = raw;

  if (preserveParagraphs) {
    text = text
      .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n');
  }

  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&mdash;|&ndash;/gi, '—')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/<[^>]*>/g, preserveParagraphs ? '' : ' ');

  // Remove external URLs, domains & WordPress feed attribution footers
  text = text
    .replace(/The post[\s\S]*?appeared first on[\s\S]*$/i, '')
    .replace(/Read more[\s\S]*$/i, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.[a-z0-9.-]+\.[a-z]{2,}\S*/gi, '');

  if (sourceHost) {
    const escapedHost = sourceHost.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`\\b(?:www\\.)?${escapedHost}\\b`, 'gi'), '');
  }

  if (sourceName) {
    const baseName = sourceName.replace(/\([^)]*\)/g, '').trim();
    if (baseName.length >= 3) {
      const escapedName = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text
        .replace(new RegExp(`\\s*[\\-|—|:]\\s*${escapedName}\\s*$`, 'gi'), '')
        .replace(new RegExp(`^\\s*${escapedName}\\s*[\\-|—|:]\\s*`, 'gi'), '');
    }
  }

  if (preserveParagraphs) {
    text = text
      .split(/\n{2,}/)
      .map((para) => para.replace(/[ \t\r\n]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n\n');
  } else {
    text = text.replace(/\s+/g, ' ').trim();
  }

  return text;
}

function extractXmlTagRaw(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  if (!m) return '';
  let content = m[1].trim();
  const cdata = content.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i);
  if (cdata) content = cdata[1];
  return content;
}

const BLOCKED_NEWS_IMAGE_PATTERNS =
  /(?:\/|_|-)(?:logo|favicon|sprite|pixel|tracking|tracker|beacon|ad-banner|ads?|banner|badge|button|social|share-default|default-image|placeholder|no-?image|fallback|watermark|genie-bazar|vercel|google[-_]?news)(?:[./_?&#-]|$)/i;

function extractXmlAttr(tag: string, attrName: string): string {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']+)["']`, 'i');
  const m = tag.match(re);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

export function sanitizeNewsImageUrl(rawUrl: string | undefined | null, baseUrl?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let cleaned = decodeHtmlEntities(rawUrl).trim();
  if (!cleaned) return null;
  if (/^(data:|javascript:|vbscript:|blob:)/i.test(cleaned)) return null;

  let resolved = cleaned;
  if (cleaned.startsWith('//')) {
    resolved = `https:${cleaned}`;
  } else if (!/^https?:\/\//i.test(cleaned)) {
    if (!baseUrl) return null;
    try {
      resolved = new URL(cleaned, baseUrl).toString();
    } catch {
      return null;
    }
  }

  // Upgrade plain http news CDN links to https only when valid public host
  if (resolved.startsWith('http://')) {
    resolved = `https://${resolved.slice('http://'.length)}`;
  }

  const check = validatePublicNewsUrl(resolved);
  if (!check.ok) return null;

  let parsed: URL;
  try {
    parsed = new URL(check.url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;

  const pathLower = parsed.pathname.toLowerCase();
  if (/\.(svg|ico|gif|bmp|avif\.txt|js|css|html?|php)$/i.test(pathLower)) {
    return null;
  }
  if (BLOCKED_NEWS_IMAGE_PATTERNS.test(parsed.pathname + parsed.search)) {
    return null;
  }

  // Dhaka Post CDN returns 403 to crawlers/browsers when the cache-busting ?cid= param is attached
  if (parsed.hostname.toLowerCase().endsWith('dhakapost.com') && parsed.searchParams.has('cid')) {
    parsed.searchParams.delete('cid');
  }

  return parsed.toString();
}

const KNOWN_SOURCE_DISPLAY_NAMES: Record<string, string> = {
  'prothomalo.com': 'প্রথম আলো',
  'dhakapost.com': 'ঢাকা পোস্ট',
  'dailyjanakantha.com': 'জনকণ্ঠ',
  'jagonews24.com': 'জাগো নিউজ ২৪',
  'somoynews.tv': 'সময় নিউজ',
  'somoynews.com.bd': 'সময় নিউজ',
  'barta24.com': 'বার্তা২৪',
  'risingbd.com': 'রাইজিংবিডি',
  'banglatribune.com': 'বাংলা ট্রিবিউন',
  'bd-pratidin.com': 'বাংলাদেশ প্রতিদিন',
  'jugantor.com': 'যুগান্তর',
  'kalerkantho.com': 'কালের কণ্ঠ',
  'samakal.com': 'সমকাল',
  'ittefaq.com.bd': 'ইত্তেফাক',
  'thedailystar.net': 'The Daily Star',
  'bdnews24.com': 'বিডিনিউজ টোয়েন্টিফোর',
  'news24bd.tv': 'নিউজ২৪',
};

function cleanSourceCreditLabel(rawCredit: string | undefined | null, fallbackSourceName: string, fallbackSourceUrl: string): string {
  const candidates = [rawCredit, fallbackSourceName, fallbackSourceUrl];
  for (const cand of candidates) {
    const trimmed = String(cand || '').replace(/\([^)]*\)/g, '').trim();
    if (!trimmed) continue;
    if (/^https?:\/\//i.test(trimmed)) {
      const host = normalizeRootHost(trimmed);
      if (host && KNOWN_SOURCE_DISPLAY_NAMES[host]) return KNOWN_SOURCE_DISPLAY_NAMES[host];
      if (host) return host;
      continue;
    }
    const lowerHost = trimmed.toLowerCase();
    if (KNOWN_SOURCE_DISPLAY_NAMES[lowerHost]) {
      return KNOWN_SOURCE_DISPLAY_NAMES[lowerHost];
    }
    return trimmed.slice(0, 60);
  }
  return 'Verified News Source';
}

function extractSourceCredit(sourceName: string, sourceUrl: string): string {
  return cleanSourceCreditLabel('', sourceName, sourceUrl);
}

function extractBestRssImage(itemXml: string, baseUrl: string): string | null {
  // 1. Prefer <media:content> with the largest width (avoid video/audio streams)
  const mediaTags = itemXml.match(/<media:content\b[^>]*>/gi) || [];
  let bestMediaUrl: string | null = null;
  let bestMediaScore = -1;
  for (const tag of mediaTags) {
    const medium = extractXmlAttr(tag, 'medium').toLowerCase();
    const type = extractXmlAttr(tag, 'type').toLowerCase();
    if (medium === 'video' || medium === 'audio' || type.startsWith('video/') || type.startsWith('audio/')) {
      continue;
    }
    const rawUrl = extractXmlAttr(tag, 'url');
    const safeUrl = sanitizeNewsImageUrl(rawUrl, baseUrl);
    if (!safeUrl) continue;
    const width = Number(extractXmlAttr(tag, 'width')) || 0;
    const height = Number(extractXmlAttr(tag, 'height')) || 0;
    if (width > 0 && width < 200) continue;
    const score = width > 0 ? width * (height > 0 ? Math.min(height, 2000) : 1) : 600;
    if (score > bestMediaScore) {
      bestMediaScore = score;
      bestMediaUrl = safeUrl;
    }
  }
  if (bestMediaUrl) return bestMediaUrl;

  // 2. Check <enclosure type="image/...">
  const enclosures = itemXml.match(/<enclosure\b[^>]*>/gi) || [];
  for (const tag of enclosures) {
    const type = extractXmlAttr(tag, 'type').toLowerCase();
    const rawUrl = extractXmlAttr(tag, 'url');
    if (type && !type.startsWith('image/')) continue;
    if (!type && !/\.(jpe?g|png|webp)(\?|$)/i.test(rawUrl)) continue;
    const safeUrl = sanitizeNewsImageUrl(rawUrl, baseUrl);
    if (safeUrl) return safeUrl;
  }

  // 3. Check <media:thumbnail> (skip tiny thumbnails)
  const thumbs = itemXml.match(/<media:thumbnail\b[^>]*>/gi) || [];
  for (const tag of thumbs) {
    const width = Number(extractXmlAttr(tag, 'width')) || 0;
    if (width > 0 && width < 200) continue;
    const rawUrl = extractXmlAttr(tag, 'url');
    const safeUrl = sanitizeNewsImageUrl(rawUrl, baseUrl);
    if (safeUrl) return safeUrl;
  }

  // 4. Fallback: editorial <img> inside description/content (strictly skip ads/banners/badges)
  const rawHtml = `${extractXmlTagRaw(itemXml, 'content:encoded')} ${extractXmlTagRaw(itemXml, 'description')}`;
  const imgTags = rawHtml.match(/<img\b[^>]*>/gi) || [];
  for (const img of imgTags) {
    const alt = extractXmlAttr(img, 'alt');
    if (/advert|sponsor|promo|badge|logo|icon|google\s*news/i.test(alt)) continue;
    const height = Number(extractXmlAttr(img, 'height')) || 0;
    const width = Number(extractXmlAttr(img, 'width')) || 0;
    if ((height > 0 && height < 120) || (width > 0 && width < 180)) continue;
    const src = extractXmlAttr(img, 'src') || extractXmlAttr(img, 'data-src');
    const safeUrl = sanitizeNewsImageUrl(src, baseUrl);
    if (safeUrl) return safeUrl;
  }

  return null;
}

export async function fetchArticleOgImage(articleUrl: string): Promise<string | null> {
  const check = validatePublicNewsUrl(articleUrl);
  if (!check.ok) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(check.url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('html') && !ct.includes('xml')) return null;

    const fullText = await res.text();
    const head = fullText.slice(0, 160_000);
    const baseUrl = res.url || check.url;

    const extractMeta = (attr: 'property' | 'name', key: string): string => {
      const reA = new RegExp(
        `<meta[^>]+${attr}=["']${key}["'][^>]+content=["']([^"']+)["'][^>]*>`,
        'i'
      );
      const reB = new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${key}["'][^>]*>`,
        'i'
      );
      return (head.match(reA)?.[1] || head.match(reB)?.[1] || '').trim();
    };

    const candidates = [
      extractMeta('property', 'og:image:secure_url'),
      extractMeta('property', 'og:image'),
      extractMeta('name', 'twitter:image'),
      extractMeta('name', 'twitter:image:src'),
      extractMeta('property', 'twitter:image'),
      head.match(/<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i)?.[1] || '',
    ];

    for (const raw of candidates) {
      const safe = sanitizeNewsImageUrl(raw, baseUrl);
      if (safe) return safe;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface ParsedFeedItem {
  title: string;
  link: string;
  summary: string;
  body: string;
  imageUrl: string | null;
  publishedAt: string;
  validDate: boolean;
}

function parseRssOrAtom(
  xmlText: string,
  feedUrl: string,
  sourceName: string,
  sourceHost: string
): ParsedFeedItem[] {
  const out: ParsedFeedItem[] = [];

  const rssItems = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const item of rssItems.slice(0, 15)) {
    const rawTitle = extractXmlTagRaw(item, 'title');
    const title = cleanArticleText(rawTitle, sourceName, sourceHost, false);
    let link = decodeHtmlEntities(extractXmlTagRaw(item, 'link'));
    if (!link) {
      const guid = decodeHtmlEntities(extractXmlTagRaw(item, 'guid'));
      if (guid.startsWith('http')) link = guid;
    }
    const rawDate = decodeHtmlEntities(
      extractXmlTagRaw(item, 'pubDate') ||
        extractXmlTagRaw(item, 'dc:date') ||
        extractXmlTagRaw(item, 'published')
    );
    const rawDesc = extractXmlTagRaw(item, 'description');
    const rawEncoded = extractXmlTagRaw(item, 'content:encoded');
    const rawFull = rawEncoded.length > rawDesc.length ? rawEncoded : rawDesc;

    const body = cleanArticleText(rawFull, sourceName, sourceHost, true).slice(0, 3000);
    const summary = cleanArticleText(rawDesc || rawEncoded, sourceName, sourceHost, false).slice(0, 260);
    const imageUrl = extractBestRssImage(item, link || feedUrl);
    const parsedMs = rawDate ? Date.parse(rawDate) : NaN;
    const validDate = !Number.isNaN(parsedMs);
    out.push({
      title,
      link: link || feedUrl,
      summary,
      body: body || summary,
      imageUrl,
      publishedAt: validDate ? new Date(parsedMs).toISOString() : new Date().toISOString(),
      validDate,
    });
  }

  if (out.length === 0) {
    const atomEntries = xmlText.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
    for (const entry of atomEntries.slice(0, 15)) {
      const rawTitle = extractXmlTagRaw(entry, 'title');
      const title = cleanArticleText(rawTitle, sourceName, sourceHost, false);
      const linkMatch = entry.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
      const link = linkMatch ? linkMatch[1].trim() : feedUrl;
      const rawDate = decodeHtmlEntities(
        extractXmlTagRaw(entry, 'published') || extractXmlTagRaw(entry, 'updated')
      );
      const rawSummary = extractXmlTagRaw(entry, 'summary');
      const rawContent = extractXmlTagRaw(entry, 'content');
      const rawFull = rawContent.length > rawSummary.length ? rawContent : rawSummary;

      const body = cleanArticleText(rawFull, sourceName, sourceHost, true).slice(0, 3000);
      const summary = cleanArticleText(rawSummary || rawContent, sourceName, sourceHost, false).slice(0, 260);
      const imageUrl = extractBestRssImage(entry, link || feedUrl);
      const parsedMs = rawDate ? Date.parse(rawDate) : NaN;
      const validDate = !Number.isNaN(parsedMs);
      out.push({
        title,
        link,
        summary,
        body: body || summary,
        imageUrl,
        publishedAt: validDate ? new Date(parsedMs).toISOString() : new Date().toISOString(),
        validDate,
      });
    }
  }

  return out;
}

async function fetchTextSafe(targetUrl: string): Promise<{ ok: boolean; status: number; text: string; finalUrl: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html',
      },
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text: text.slice(0, 400_000), finalUrl: res.url || targetUrl };
  } catch {
    return { ok: false, status: 0, text: '', finalUrl: targetUrl };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFeedFromSource(source: NewsSource): Promise<{
  ok: boolean;
  message: string;
  items: ParsedFeedItem[];
}> {
  const host = normalizeRootHost(source.url);
  const first = await fetchTextSafe(source.url);
  if (!first.ok) {
    return {
      ok: false,
      message:
        first.status === 0
          ? 'Could not reach news channel (network/timeout).'
          : first.status === 403
          ? 'Channel blocked automated server fetch (HTTP 403).'
          : `Channel returned HTTP ${first.status}.`,
      items: [],
    };
  }

  let xml = first.text;
  let feedUrl = first.finalUrl;

  if (!/<(rss|feed|RDF)\b/i.test(xml)) {
    // Look for RSS/Atom alternate link inside HTML head
    const altMatch =
      xml.match(
        /<link[^>]+rel=["'][^"']*alternate[^"']*["'][^>]+type=["']application\/(rss|atom)\+xml["'][^>]+href=["']([^"']+)["']/i
      ) ||
      xml.match(
        /<link[^>]+type=["']application\/(rss|atom)\+xml["'][^>]+href=["']([^"']+)["']/i
      );

    const candidates: string[] = [];
    if (altMatch && altMatch[2]) {
      try {
        candidates.push(new URL(altMatch[2], source.url).toString());
      } catch {
        // ignore invalid href
      }
    }

    try {
      const origin = new URL(source.url).origin;
      candidates.push(
        `${origin}/feed`,
        `${origin}/rss.xml`,
        `${origin}/rss/rss.xml`,
        `${origin}/rss`
      );
    } catch {
      // ignore
    }

    for (const candidate of candidates) {
      const check = validatePublicNewsUrl(candidate);
      if (!check.ok) continue;
      const feedRes = await fetchTextSafe(check.url);
      if (feedRes.ok && /<(rss|feed|RDF)\b/i.test(feedRes.text)) {
        xml = feedRes.text;
        feedUrl = feedRes.finalUrl;
        break;
      }
    }
  }

  if (!/<(rss|feed|RDF)\b/i.test(xml)) {
    return {
      ok: false,
      message: 'Site reachable, but publishes no readable public RSS/Atom feed.',
      items: [],
    };
  }

  const parsed = parseRssOrAtom(xml, feedUrl, source.name, host);
  if (parsed.length === 0) {
    return {
      ok: false,
      message: 'Feed parsed cleanly but contained zero articles.',
      items: [],
    };
  }
  return {
    ok: true,
    message: `Fetched ${parsed.length} items from feed.`,
    items: parsed,
  };
}

export async function collectApprovedNews(force = false): Promise<{
  state: NewsStoreState;
  collected: number;
  published: number;
  pending: number;
}> {
  let rawState = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  rawState = await ensureNewsSeeded(rawState);

  const lifecycle = runNewsLifecycle(rawState);
  let state = lifecycle.state;

  const activeSources = state.sources.filter((s) => s.is_active);
  if (activeSources.length === 0) {
    if (lifecycle.changed) await writeExtJson(EXT_KEYS.news, state);
    return { state, collected: 0, published: 0, pending: 0 };
  }

  // Automatic background throttle: max once per 15 minutes unless forced or unchecked channels exist
  const hasUncheckedActiveSource = activeSources.some((s) => s.last_checked_at === null);
  if (!force && !hasUncheckedActiveSource && state.lastCollectedAt) {
    const ageMs = Date.now() - Date.parse(state.lastCollectedAt);
    if (!Number.isNaN(ageMs) && ageMs < 15 * 60 * 1000) {
      if (lifecycle.changed) await writeExtJson(EXT_KEYS.news, state);
      return { state, collected: 0, published: 0, pending: 0 };
    }
  }

  const existingLinks = new Set(state.articles.map((a) => a.link.toLowerCase()));
  const expiredLinks = new Set(state.expiredKeys || []);
  let newlyCollected = 0;
  let newlyPublished = 0;
  let newlyPending = 0;
  const expiryHours = Math.min(24, Math.max(1, Number(state.config.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS));
  const expiryMs = expiryHours * 60 * 60 * 1000;

  const updatedSources: NewsSource[] = [...state.sources];
  const newArticles: NewsArticle[] = [];

  const activeIndices = updatedSources
    .map((src, idx) => ({ src, idx }))
    .filter(({ src }) => src.is_active);

  const BATCH_SIZE = 5;
  for (let b = 0; b < activeIndices.length; b += BATCH_SIZE) {
    const batch = activeIndices.slice(b, b + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async ({ src, idx }) => {
        const srcCheck = validatePublicNewsUrl(src.url);
        if (!srcCheck.ok) {
          return {
            idx,
            src,
            srcCheck,
            res: {
              ok: false,
              message: srcCheck.error,
              items: [] as ParsedFeedItem[],
            },
          };
        }
        const res = await fetchFeedFromSource(src);
        return { idx, src, srcCheck, res };
      })
    );

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    for (const { idx, src, srcCheck, res } of results) {
      updatedSources[idx] = {
        ...src,
        last_checked_at: nowIso,
        last_status: res.ok ? 'ok' : 'error',
        last_message: res.message,
      };

      if (!res.ok || !srcCheck.ok) continue;

      for (const item of res.items) {
        const linkCheck = validatePublicNewsUrl(item.link);
        if (!linkCheck.ok) continue;

        const lowerUrl = linkCheck.url.toLowerCase();
        if (existingLinks.has(lowerUrl) || expiredLinks.has(lowerUrl)) continue;
        if (!item.title || item.title.length < 8) continue;

        // Enforce strict expiry window (default/max 24h): reject posts already published > expiryHours ago
        const pubMs = Date.parse(item.publishedAt);
        if (item.validDate && !Number.isNaN(pubMs)) {
          const ageMs = nowMs - pubMs;
          if (ageMs >= expiryMs) {
            continue;
          }
        }

        existingLinks.add(lowerUrl);
        const srcHost = srcCheck.host.replace(/^www\./, '');
        const itemHost = linkCheck.host.replace(/^www\./, '');
        const hostMatches =
          itemHost === srcHost || itemHost.endsWith(`.${srcHost}`) || srcHost.endsWith(`.${itemHost}`);

        const reliable = Boolean(hostMatches && item.validDate && item.title.length >= 10);
        const shouldAutoPublish = Boolean(
          src.trusted && state.config.auto_publish_verified && reliable
        );

        const baseAnchorMs =
          item.validDate && !Number.isNaN(pubMs) ? Math.min(pubMs, nowMs) : nowMs;
        const expiresAtIso = new Date(baseAnchorMs + expiryMs).toISOString();

        const article: NewsArticle = {
          id: `news-${crypto.randomUUID().slice(0, 10)}`,
          source_id: src.id,
          source_name: src.name,
          source_url: src.url,
          title: item.title.slice(0, 220),
          link: linkCheck.url,
          summary: item.summary,
          body: item.body || item.summary,
          image_url: item.imageUrl || null,
          image_alt: item.title.slice(0, 140),
          image_checked_at: item.imageUrl ? nowIso : null,
          source_credit: extractSourceCredit(src.name, src.url),
          published_at: item.publishedAt,
          collected_at: nowIso,
          verified: reliable,
          verification_note: reliable
            ? `Verified domain (${itemHost}) & publication timestamp`
            : !hostMatches
            ? `External link domain (${itemHost}) requires manual Admin verification`
            : 'Missing verified publication date — held for Admin verification',
          status: shouldAutoPublish ? 'published' : 'pending',
          archived_at: null,
          expires_at: expiresAtIso,
        };

        newArticles.push(article);
        newlyCollected++;
        if (article.status === 'published') newlyPublished++;
        else newlyPending++;
      }
    }
  }

  // Enrich up to 12 newly collected articles missing an RSS image via their original page og:image
  const needingImages = newArticles.filter((a) => !a.image_url && a.link).slice(0, 12);
  if (needingImages.length > 0) {
    const checkedIso = new Date().toISOString();
    await Promise.all(
      needingImages.map(async (article) => {
        const ogImg = await fetchArticleOgImage(article.link);
        article.image_url = ogImg;
        article.image_checked_at = checkedIso;
      })
    );
  }

  state = {
    ...state,
    sources: updatedSources,
    articles: [...newArticles, ...state.articles].slice(0, 150),
    lastCollectedAt: new Date().toISOString(),
  };

  const postLifecycle = runNewsLifecycle(state).state;
  await writeExtJson(EXT_KEYS.news, postLifecycle);

  return {
    state: postLifecycle,
    collected: newlyCollected,
    published: newlyPublished,
    pending: newlyPending,
  };
}

function toPublicNewsArticle(a: NewsArticle): PublicNewsArticle {
  return {
    id: a.id,
    title: a.title,
    summary: a.summary || '',
    body: a.body || a.summary || '',
    image_url: sanitizeNewsImageUrl(a.image_url, a.link) || null,
    image_alt: a.image_alt || a.title,
    source_credit: cleanSourceCreditLabel(a.source_credit, a.source_name, a.source_url),
    published_at: a.published_at,
    expires_at: a.expires_at,
  };
}

const NEWS_PUBLIC_CACHE_TTL_MS = 60_000;
let newsPublicCache: { payload: PublicDailyNewsPayload; cachedAt: number } | null = null;
let newsBackgroundRefreshRunning = false;

function buildPublicNewsPayload(
  state: NewsStoreState,
  enabled: boolean
): PublicDailyNewsPayload {
  const now = Date.now();
  const expiryHours = Math.min(
    24,
    Math.max(1, Number(state.config?.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS)
  );
  const latest: PublicNewsArticle[] = (state.articles || [])
    .filter((a) => a.status === 'published' && Date.parse(a.expires_at) > now)
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    .map(toPublicNewsArticle);

  return {
    enabled,
    latest,
    expiryHours,
    lastUpdatedAt: state.lastCollectedAt || null,
  };
}

function scheduleNewsBackgroundRefresh(enabled: boolean): void {
  if (newsBackgroundRefreshRunning) return;
  newsBackgroundRefreshRunning = true;

  void (async () => {
    try {
      let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
      state = await ensureNewsSeeded(state);

      if (enabled && state.config?.auto_collect && state.sources?.some((s) => s.is_active)) {
        const res = await collectApprovedNews(false);
        state = res.state;
      } else {
        const lifecycle = runNewsLifecycle(state);
        state = lifecycle.state;
        if (lifecycle.changed) {
          await writeExtJson(EXT_KEYS.news, state);
        }
      }

      const now = Date.now();
      const retryCutoffMs = now - 6 * 60 * 60 * 1000;
      const backfillTargets = (state.articles || [])
        .filter(
          (a) =>
            a.status === 'published' &&
            Date.parse(a.expires_at) > now &&
            !a.image_url &&
            a.link &&
            (!a.image_checked_at || Date.parse(a.image_checked_at) < retryCutoffMs)
        )
        .slice(0, 12);

      if (backfillTargets.length > 0) {
        const checkedIso = new Date().toISOString();
        await Promise.all(
          backfillTargets.map(async (article) => {
            const img = await fetchArticleOgImage(article.link);
            article.image_checked_at = checkedIso;
            if (img) {
              article.image_url = img;
              article.image_alt = article.title.slice(0, 140);
            }
          })
        );
        await writeExtJson(EXT_KEYS.news, state);
      }

      newsPublicCache = {
        payload: buildPublicNewsPayload(state, enabled),
        cachedAt: Date.now(),
      };
    } catch {
      // ignore background refresh error; keep serving stored articles
    } finally {
      newsBackgroundRefreshRunning = false;
    }
  })();
}

export async function getPublicDailyNews(): Promise<PublicDailyNewsPayload> {
  const now = Date.now();
  if (newsPublicCache && now - newsPublicCache.cachedAt < NEWS_PUBLIC_CACHE_TTL_MS) {
    return newsPublicCache.payload;
  }

  const flags = await getFeatureFlags();
  let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);

  const lifecycle = runNewsLifecycle(state);
  state = lifecycle.state;
  if (lifecycle.changed) {
    void writeExtJson(EXT_KEYS.news, state).catch(() => {});
  }

  const payload = buildPublicNewsPayload(state, flags.daily_news_enabled);

  // Only block on initial cold load when zero published articles exist yet
  if (
    payload.latest.length === 0 &&
    flags.daily_news_enabled &&
    state.config?.auto_collect &&
    state.sources?.some((s) => s.is_active)
  ) {
    const res = await collectApprovedNews(false);
    const freshPayload = buildPublicNewsPayload(res.state, flags.daily_news_enabled);
    newsPublicCache = { payload: freshPayload, cachedAt: Date.now() };
    scheduleNewsBackgroundRefresh(flags.daily_news_enabled);
    return freshPayload;
  }

  newsPublicCache = { payload, cachedAt: Date.now() };
  scheduleNewsBackgroundRefresh(flags.daily_news_enabled);
  return payload;
}

export async function getPublishedNewsArticleById(
  articleId: string
): Promise<PublicNewsArticle | null> {
  const cleanId = String(articleId || '').trim();
  if (!cleanId || cleanId.length > 100) return null;

  let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const now = Date.now();
  const target = (state.articles || []).find(
    (a) => a.id === cleanId && a.status === 'published' && Date.parse(a.expires_at) > now
  );
  if (!target) return null;

  // On-demand og:image lookup when an existing article is shared before backfill finished
  if (!target.image_url && target.link) {
    const retryCutoffMs = now - 30 * 60 * 1000;
    if (!target.image_checked_at || Date.parse(target.image_checked_at) < retryCutoffMs) {
      const img = await fetchArticleOgImage(target.link);
      target.image_checked_at = new Date().toISOString();
      if (img) {
        target.image_url = img;
        target.image_alt = target.title.slice(0, 140);
      }
      await writeExtJson(EXT_KEYS.news, state);
    }
  }

  return toPublicNewsArticle(target);
}

export async function createManualNewsArticle(input: {
  title: string;
  summary: string;
  body?: string;
  image_url?: string | null;
  source_credit?: string | null;
  source_url?: string | null;
}): Promise<NewsArticle> {
  const title = String(input.title || '').replace(/\s+/g, ' ').trim().slice(0, 220);
  const summary = String(input.summary || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  const body = String(input.body || summary).trim().slice(0, 5000);
  if (title.length < 5) throw new Error('Headline must be at least 5 characters.');
  if (!summary && !body) throw new Error('Please provide a short summary or article body.');

  let safeImageUrl: string | null = null;
  if (input.image_url && input.image_url.trim()) {
    safeImageUrl = sanitizeNewsImageUrl(input.image_url.trim());
    if (!safeImageUrl) {
      throw new Error('Please provide a valid public HTTPS news image URL (not a logo or banner).');
    }
  }

  let safeSourceUrl = 'https://genie-bazar-bd.vercel.app';
  if (input.source_url && input.source_url.trim()) {
    const check = validatePublicNewsUrl(input.source_url.trim());
    if (!check.ok) throw new Error(check.error);
    safeSourceUrl = check.url;
  }

  let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiryHours = Math.min(24, Math.max(1, Number(state.config?.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS));
  const id = `news-${crypto.randomUUID().slice(0, 10)}`;

  const article: NewsArticle = {
    id,
    source_id: 'manual-editorial',
    source_name: (input.source_credit || 'GENIE News Desk').trim().slice(0, 80),
    source_url: safeSourceUrl,
    title,
    link: safeSourceUrl,
    summary: summary || body.slice(0, 260),
    body: body || summary,
    image_url: safeImageUrl,
    image_alt: title.slice(0, 140),
    image_checked_at: nowIso,
    source_credit: (input.source_credit || 'GENIE News Desk').trim().slice(0, 60),
    published_at: nowIso,
    collected_at: nowIso,
    verified: true,
    verification_note: 'Manually published by Admin',
    status: 'published',
    archived_at: null,
    expires_at: new Date(nowMs + expiryHours * 60 * 60 * 1000).toISOString(),
  };

  const nextState: NewsStoreState = {
    ...state,
    articles: [article, ...(state.articles || [])].slice(0, 150),
  };
  await writeExtJson(EXT_KEYS.news, nextState);
  return article;
}

export async function addNewsSource(
  name: string,
  url: string,
  trusted: boolean
): Promise<NewsSource[]> {
  const check = validatePublicNewsUrl(url);
  if (!check.ok) throw new Error(check.error);

  let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const cleanName = name.trim() || check.host.replace(/^www\./, '');
  const src: NewsSource = {
    id: `src-${crypto.randomUUID().slice(0, 8)}`,
    name: cleanName.slice(0, 80),
    url: check.url,
    trusted,
    is_active: true,
    last_checked_at: null,
    last_status: 'pending',
    last_message: 'Added — click Collect & Verify News Now to fetch articles.',
    created_at: new Date().toISOString(),
  };

  const next: NewsStoreState = {
    ...state,
    config: { ...DEFAULT_NEWS_STATE.config, ...(state.config || {}) },
    sources: [src, ...(state.sources || [])],
    articles: state.articles || [],
  };
  await writeExtJson(EXT_KEYS.news, next);
  return next.sources;
}

export async function toggleNewsSource(
  id: string,
  patch: Partial<Pick<NewsSource, 'trusted' | 'is_active'>>
): Promise<NewsSource[]> {
  let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const sources = (state.sources || []).map((s) =>
    s.id === id
      ? {
          ...s,
          trusted: patch.trusted !== undefined ? patch.trusted : s.trusted,
          is_active: patch.is_active !== undefined ? patch.is_active : s.is_active,
        }
      : s
  );
  await writeExtJson(EXT_KEYS.news, { ...state, sources });
  return sources;
}

export async function deleteNewsSource(id: string): Promise<NewsSource[]> {
  let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const sources = (state.sources || []).filter((s) => s.id !== id);
  const articles = (state.articles || []).filter((a) => a.source_id !== id);
  await writeExtJson(EXT_KEYS.news, { ...state, sources, articles });
  return sources;
}

export async function updateNewsConfig(
  patch: Partial<DailyNewsConfig>
): Promise<DailyNewsConfig> {
  let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const nextHours =
    patch.expiry_hours !== undefined
      ? Math.min(24, Math.max(1, Math.round(Number(patch.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS)))
      : state.config?.expiry_hours ?? DEFAULT_NEWS_EXPIRY_HOURS;
  const config: DailyNewsConfig = {
    auto_collect:
      patch.auto_collect !== undefined
        ? Boolean(patch.auto_collect)
        : state.config?.auto_collect ?? true,
    auto_publish_verified:
      patch.auto_publish_verified !== undefined
        ? Boolean(patch.auto_publish_verified)
        : state.config?.auto_publish_verified ?? true,
    expiry_hours: nextHours,
    archive_retention_days: 0,
  };

  const expiryMs = nextHours * 60 * 60 * 1000;
  const nowMs = Date.now();
  const adjustedArticles = (state.articles || []).map((a) => {
    const pubMs = Date.parse(a.published_at);
    const colMs = Date.parse(a.collected_at);
    const anchor = !Number.isNaN(pubMs) ? Math.min(pubMs, nowMs) : !Number.isNaN(colMs) ? colMs : nowMs;
    return {
      ...a,
      expires_at: new Date(anchor + expiryMs).toISOString(),
    };
  });

  const postLifecycle = runNewsLifecycle({ ...state, config, articles: adjustedArticles }).state;
  await writeExtJson(EXT_KEYS.news, postLifecycle);
  return config;
}

export async function updateNewsArticleStatus(
  id: string,
  action: 'publish' | 'archive' | 'delete'
): Promise<NewsArticle[]> {
  let state = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  state = await ensureNewsSeeded(state);
  const expiryMs =
    Math.min(24, Math.max(1, Number(state.config?.expiry_hours) || DEFAULT_NEWS_EXPIRY_HOURS)) *
    60 *
    60 *
    1000;
  let articles = state.articles || [];
  const expiredKeys = new Set<string>(state.expiredKeys || []);

  if (action === 'delete' || action === 'archive') {
    const target = articles.find((a) => a.id === id);
    if (target?.link) expiredKeys.add(target.link.toLowerCase());
    articles = articles.filter((a) => a.id !== id);
  } else if (action === 'publish') {
    const nowMs = Date.now();
    articles = articles.map((a) => {
      if (a.id !== id) return a;
      const pubMs = Date.parse(a.published_at);
      const anchor = !Number.isNaN(pubMs) ? Math.min(pubMs, nowMs) : nowMs;
      return {
        ...a,
        status: 'published' as const,
        verified: true,
        archived_at: null,
        expires_at: new Date(Math.max(nowMs + 30 * 60 * 1000, anchor + expiryMs)).toISOString(),
      };
    });
  }

  await writeExtJson(EXT_KEYS.news, {
    ...state,
    articles,
    expiredKeys: Array.from(expiredKeys).slice(-600),
  });
  return articles;
}

export async function getAdminCommunityOverview(): Promise<AdminCommunityPayload> {
  const flags = await getFeatureFlags();
  const quiz = await getDailyQuizPublic(false);
  const puzzle = await getDailyPuzzlePublic();
  let newsState = await readExtJson<NewsStoreState>(EXT_KEYS.news, DEFAULT_NEWS_STATE);
  newsState = await ensureNewsSeeded(newsState);
  const lifecycle = runNewsLifecycle(newsState);
  newsState = lifecycle.state;
  if (lifecycle.changed) {
    await writeExtJson(EXT_KEYS.news, newsState);
  }

  const articles = newsState.articles || [];
  return {
    flags,
    quiz,
    puzzle,
    news: {
      config: { ...DEFAULT_NEWS_STATE.config, ...(newsState.config || {}) },
      sources: newsState.sources || [],
      pending: articles.filter((a) => a.status === 'pending'),
      latest: articles.filter((a) => a.status === 'published'),
      archived: [],
      lastCollectedAt: newsState.lastCollectedAt || null,
    },
  };
}
