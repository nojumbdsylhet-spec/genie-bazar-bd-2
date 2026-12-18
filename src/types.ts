export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export type ProductType = 'direct' | 'external';

export interface PublicSettings {
  site_name: string;
  site_logo: string;
  announcement_enabled: boolean;
  announcement_text: string;
  contact_email: string;
  contact_phone: string;
  contact_address: string;
  about_text: string;
  support_hours: string;
  copyright_text: string;
  currency_symbol: string;
  delivery_fee: number;
  free_delivery_threshold: number;
  gaming_zone_locked: boolean;
}

export interface AdminSettings extends PublicSettings {
  whatsapp_number: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}

export interface HeroSlide {
  id: number;
  title: string;
  description: string;
  image_url: string;
  button_text: string;
  button_link: string;
  sort_order: number;
  is_active: boolean;
}

export interface PromoSlide {
  id: number;
  title: string;
  subtitle: string;
  image_url: string;
  link_url: string;
  link_text: string;
  sort_order: number;
  is_active: boolean;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  category_id: number | null;
  category_name?: string;
  price: number;
  compare_at_price: number | null;
  description: string;
  details: string[];
  images: string[];
  stock: number;
  product_type: ProductType;
  external_url: string;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StorefrontPayload {
  settings: PublicSettings;
  categories: Category[];
  heroSlides: HeroSlide[];
  promoSlides: PromoSlide[];
  products: Product[];
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItemRecord {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  product_image: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderStatusHistoryEntry {
  id: number;
  order_id: number;
  status: OrderStatus;
  note: string;
  changed_at: string;
}

export interface OrderRecord {
  id: number;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  order_notes: string;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
  items: OrderItemRecord[];
  history: OrderStatusHistoryEntry[];
}

export interface OrderCreationResponse {
  order: OrderRecord;
  whatsapp_number: string;
  whatsapp_url: string;
}

export interface CustomerSummary {
  customer_phone: string;
  customer_name: string;
  delivery_address: string;
  order_count: number;
  total_spent: number;
  last_order_at: string;
}

export interface AdminStats {
  total_orders: number;
  pending_orders: number;
  delivered_orders: number;
  total_revenue: number;
  total_products: number;
  low_stock_products: number;
  total_customers: number;
}

export interface GameMeta {
  id: string;
  name: string;
  genre: string;
  description: string;
  controlsHint: string;
}

export const GAMING_ZONE_GAMES: GameMeta[] = [
  {
    id: 'snake-io',
    name: 'Snake.io: Slither Worms',
    genre: 'Arcade',
    description:
      'Glide across the glowing arena, devour energy orbs, boost past rival worms, and grow into the longest serpent.',
    controlsHint: 'Mouse / Touch Drag or Arrow Keys · Hold Click / Space to Boost',
  },
  {
    id: 'real-bus-driving',
    name: 'Real Bus Driving',
    genre: 'Driving',
    description:
      'Steer your luxury city coach down the sunlit boulevard, dodge traffic, and pull into bus shelters to board passengers.',
    controlsHint: 'Arrow Keys / WASD or On-Screen Steering & Pedals',
  },
  {
    id: 'perfect-landing',
    name: 'Perfect Landing: Plane Pilot',
    genre: 'Flight',
    description:
      'Control altitude, airspeed, and pitch through mountain winds to nail smooth centerline touchdowns on short airport runways.',
    controlsHint: 'Up/Down (Pitch), Left/Right (Throttle) or On-Screen Flight Controls',
  },
  {
    id: 'dino-survivor',
    name: 'Dino Survivor',
    genre: 'Survival',
    description:
      'Outrun relentless prehistoric dinosaur waves, auto-fire plasma bolts, collect XP gems, and unlock stacked survival upgrades.',
    controlsHint: 'WASD / Arrow Keys or Touch Pad · Auto-Fire Enabled',
  },
  {
    id: 'ludo-king',
    name: 'Ludo King',
    genre: 'Board',
    description:
      'Roll the lucky dice, sprint 4 tokens around the classic 4-corner board, capture opponents, and race all tokens safely home.',
    controlsHint: 'Click / Tap Dice to Roll · Click Highlighted Token to Move',
  },
  {
    id: 'arrow-puzzle',
    name: 'Arrow Escape Puzzle',
    genre: 'Puzzle',
    description:
      'Spot arrows with a clear path to the edge and tap them in the right order to untangle every vibrant level.',
    controlsHint: 'Tap / Click Any Clear Arrow · Use Hint When Stuck',
  },
  {
    id: 'cooking-fever',
    name: 'Cooking Fever: Bistro',
    genre: 'Arcade',
    description:
      'Grill sizzling patties, cook golden fries, pour chilled sodas, and serve counter guests before their patience runs out.',
    controlsHint: 'Tap Grill / Drink Stations · Tap Ready Plates to Serve',
  },
  {
    id: 'word-search',
    name: 'Word Search Quest',
    genre: 'Word',
    description:
      'Swipe or drag across hidden horizontal, vertical, and diagonal words across themed puzzles before the clock runs down.',
    controlsHint: 'Click & Drag (or Touch Drag) Letters · Tap Hint to Reveal',
  },
  {
    id: 'vlinder-dressup',
    name: 'Vlinder Avatar Dress Up',
    genre: 'Fashion',
    description:
      'Mix hairstyles, expressions, outfits, shoes, wings, and magical props to style your avatar and score on the Runway!',
    controlsHint: 'Tap Style Categories & Colors · Click Score Look for Points',
  },
];

export interface PublicAnalyticsSummary {
  online_visitors: number;
  total_unique_visitors: number;
  today_visitors: number;
  weekly_visitors: number;
  monthly_visitors: number;
  total_page_views: number;
  today_page_views: number;
  total_game_plays: number;
}

export interface GameStatRecord {
  game_id: string;
  game_name: string;
  total_plays: number;
  unique_players: number;
  high_score: number;
  avg_duration_seconds: number;
  active_players: number;
  last_played_at: string | null;
}

export interface LiveVisitorSession {
  session_id: string;
  visitor_code: string;
  current_view: string;
  current_game: string;
  device_type: string;
  first_seen_at: string;
  last_seen_at: string;
}

export interface PageViewBreakdownItem {
  view_name: string;
  views: number;
  unique_visitors: number;
}

export interface DailyTrafficPoint {
  date: string;
  visitors: number;
  page_views: number;
  game_plays: number;
}

export interface RecentGamePlayItem {
  id: number;
  visitor_code: string;
  game_id: string;
  game_name: string;
  score: number;
  duration_seconds: number;
  played_at: string;
}

export interface AdminAnalyticsPayload {
  summary: PublicAnalyticsSummary;
  active_sessions: LiveVisitorSession[];
  game_stats: GameStatRecord[];
  page_breakdown: PageViewBreakdownItem[];
  daily_traffic: DailyTrafficPoint[];
  recent_game_plays: RecentGamePlayItem[];
}

export interface CommunityFeatureFlags {
  prayer_times_enabled: boolean;
  daily_quiz_enabled: boolean;
  weather_update_enabled: boolean;
  puzzle_zone_enabled: boolean;
  daily_news_enabled: boolean;
}

export interface DailyQuizQuestion {
  id: string;
  category: 'Islamic' | 'General Knowledge';
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface DailyQuizDay {
  date: string;
  publishedAt: string;
  questions: DailyQuizQuestion[];
  sourceNote: string;
}

export interface DailyQuizPayload {
  enabled: boolean;
  today: DailyQuizDay;
  archive: DailyQuizDay[];
  retentionDays: number;
}

export interface PuzzleMathItem {
  id: string;
  prompt: string;
  answer: number;
  hint: string;
}

export interface PuzzleWordItem {
  id: string;
  scrambled: string;
  answer: string;
  category: string;
  hint: string;
}

export interface PuzzleSudokuBoard {
  size: 6;
  given: number[][];
  solution: number[][];
}

export interface DailyPuzzleDay {
  date: string;
  publishedAt: string;
  sudoku: PuzzleSudokuBoard;
  math: PuzzleMathItem[];
  wordPuzzle: PuzzleWordItem[];
}

export interface DailyPuzzlePayload {
  enabled: boolean;
  today: DailyPuzzleDay;
  archive: DailyPuzzleDay[];
  retentionDays: number;
}

export interface NewsSource {
  id: string;
  name: string;
  url: string;
  trusted: boolean;
  is_active: boolean;
  last_checked_at: string | null;
  last_status: 'ok' | 'error' | 'pending';
  last_message: string;
  created_at: string;
}

export interface NewsArticle {
  id: string;
  source_id: string;
  source_name: string;
  source_url: string;
  title: string;
  link: string;
  summary: string;
  body?: string;
  published_at: string;
  collected_at: string;
  verified: boolean;
  verification_note: string;
  status: 'pending' | 'published' | 'archived';
  archived_at: string | null;
  expires_at: string;
}

export interface PublicNewsArticle {
  id: string;
  title: string;
  summary: string;
  body: string;
  published_at: string;
  expires_at: string;
}

export interface DailyNewsConfig {
  auto_collect: boolean;
  auto_publish_verified: boolean;
  expiry_hours: number;
  archive_retention_days: number;
}

export interface PublicDailyNewsPayload {
  enabled: boolean;
  latest: PublicNewsArticle[];
  expiryHours: number;
  lastUpdatedAt: string | null;
}

export interface AdminCommunityPayload {
  flags: CommunityFeatureFlags;
  quiz: DailyQuizPayload;
  puzzle: DailyPuzzlePayload;
  news: {
    config: DailyNewsConfig;
    sources: NewsSource[];
    pending: NewsArticle[];
    latest: NewsArticle[];
    archived: NewsArticle[];
    lastCollectedAt: string | null;
  };
}

export type CustomerAccountStatus = 'Unverified' | 'Active' | 'Suspended';
export type NewsletterSubscriptionStatus = 'Pending' | 'Active' | 'Unsubscribed';

export interface RegisteredCustomer {
  id: number;
  auth_user_id: string | null;
  full_name: string;
  email: string;
  phone: string;
  delivery_address: string;
  email_verified: boolean;
  account_status: CustomerAccountStatus;
  verified_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  order_count?: number;
  total_spent?: number;
  newsletter_status?: NewsletterSubscriptionStatus;
}

export interface NewsletterSubscriber {
  id: number;
  customer_id: number | null;
  auth_user_id: string | null;
  email: string;
  subscriber_name: string;
  status: NewsletterSubscriptionStatus;
  verification_status: boolean;
  subscribed_at: string | null;
  unsubscribed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductEmailLogEntry {
  id: number;
  product_id: number;
  product_name?: string;
  subscriber_email: string;
  status: 'sent' | 'failed' | 'skipped';
  provider: string;
  error_message: string;
  sent_at: string;
}

export interface EmailServiceStatus {
  configured: boolean;
  provider: 'resend' | 'brevo' | 'supabase-auth-only';
  fromEmail: string;
}

export interface ProductNotificationSummary {
  attempted: number;
  sent: number;
  failed: number;
  skipped: number;
  provider: string;
  providerConfigured: boolean;
  reason?: string;
}



