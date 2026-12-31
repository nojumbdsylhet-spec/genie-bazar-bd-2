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
  github_releases_repo?: string;
}

export interface AppReleaseInfo {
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
  {
    id: 'paper-io',
    name: 'Paper.io: Territory Wars',
    genre: 'Arcade',
    description:
      'Claim colorful territory across the smooth arena, loop back safely to expand your kingdom, and cut off rival trails!',
    controlsHint: 'Arrow Keys / WASD / Swipe / Mobile D-Pad',
  },
  {
    id: 'temple-run',
    name: 'Temple Endless Runner',
    genre: 'Runner',
    description:
      'Sprint through an ancient sunlit jungle temple in dynamic 3D perspective, dodge stone pillars, leap traps, and collect golden idols!',
    controlsHint: 'Left/Right Switch Lane · Up Jump · Down Slide / Mobile Pad',
  },
  {
    id: 'shark-evolution',
    name: 'Shark Ocean Hunt',
    genre: 'Arcade',
    description:
      'Swim through a sunlit underwater reef, hunt fish schools to grow larger, lunge boost through targets, and dodge sea mines!',
    controlsHint: 'Mouse / Touch Drag or Arrow Keys · Space / Boost Button',
  },
  {
    id: 'piano-tiles',
    name: 'Piano Beat Tiles',
    genre: 'Music',
    description:
      'Tap falling glossy piano keys on the beat to play real synthesized melodies and build nonstop streak combos!',
    controlsHint: 'Tap Tiles or Press A / S / D / F Keys',
  },
  {
    id: 'car-racing',
    name: 'Car Racing Turbo',
    genre: 'Driving',
    description:
      'Race your sleek sports car along a sunlit highway, weave past rival traffic, grab coins, and trigger Nitro boost!',
    controlsHint: 'Left/Right Steer · Up/Space Nitro Boost / Mobile Pad',
  },
  {
    id: '2048-puzzle',
    name: '2048 Puzzle',
    genre: 'Puzzle',
    description:
      'Slide numbered tiles across the sleek wooden board, merge matching powers, and reach the legendary 2048 tile!',
    controlsHint: 'Arrow Keys / Swipe / On-Screen Arrows',
  },
  {
    id: 'tetris-classic',
    name: 'Tetris Classic',
    genre: 'Puzzle',
    description:
      'Stack vibrant beveled blocks with ghost-piece preview, rotate smartly, clear lines, and level up the speed!',
    controlsHint: 'Left/Right Move · Up Rotate · Down Drop · Space Hard Drop',
  },
  {
    id: 'bubble-shooter',
    name: 'Bubble Shooter',
    genre: 'Arcade',
    description:
      'Aim your precision cannon, bounce glossy bubbles off walls, and pop colorful clusters before they reach the bottom!',
    controlsHint: 'Move Pointer / Touch to Aim · Tap / Click to Shoot',
  },
  {
    id: 'fruit-slice',
    name: 'Fruit Slice',
    genre: 'Arcade',
    description:
      'Swipe your glowing blade to slice flying juicy fruits into halves with splash combos while avoiding spiked bombs!',
    controlsHint: 'Swipe / Drag Mouse or Finger Across Fruits',
  },
  {
    id: 'wood-block',
    name: 'Wood Block Puzzle',
    genre: 'Puzzle',
    description:
      'Place warm carved wooden blocks onto the 8×8 grid, clear full rows or columns, and chase huge combo bonuses!',
    controlsHint: 'Tap a Block Piece, Then Tap the Board to Place',
  },
  {
    id: 'flying-bird',
    name: 'Flying Bird',
    genre: 'Arcade',
    description:
      'Flap smoothly across a sunlit parallax sky and thread through bamboo stone gates for a soaring high score!',
    controlsHint: 'Tap Screen / Click / Space / Up Arrow to Flap',
  },
  {
    id: 'memory-card',
    name: 'Memory Card Match',
    genre: 'Puzzle',
    description:
      'Flip crisp tactile cards to discover matching pairs in the fewest moves and fastest time!',
    controlsHint: 'Tap Any Two Cards to Match Pairs',
  },
  {
    id: 'tic-tac-toe',
    name: 'Tic Tac Toe',
    genre: 'Board',
    description:
      'Challenge a smart unbeatable AI bot or play a friend locally on a bold high-contrast wooden grid.',
    controlsHint: 'Tap Any Open Square · Switch AI / 2-Player Mode',
  },
  {
    id: 'chess-ai',
    name: 'Chess vs AI',
    genre: 'Board',
    description:
      'Play real legal-move chess on a tournament-green & walnut board against a responsive AI opponent.',
    controlsHint: 'Tap a Piece to Highlight Legal Moves · Tap Target Square',
  },
  {
    id: 'water-sort',
    name: 'Water Sort Puzzle',
    genre: 'Puzzle',
    description:
      'Pour layered glowing liquids between crystal tubes until every tube holds a single pure color!',
    controlsHint: 'Tap Source Tube, Then Destination Tube',
  },
  {
    id: 'brick-breaker',
    name: 'Brick Breaker',
    genre: 'Arcade',
    description:
      'Bounce a blazing energy ball off your metallic paddle to shatter multi-hit bricks across dynamic levels!',
    controlsHint: 'Move Mouse / Touch Drag or Left/Right Keys',
  },
  {
    id: 'basketball-shot',
    name: 'Basketball Shot',
    genre: 'Sports',
    description:
      'Drag to set power and arc angle, launch the leather basketball through the hoop, and rack up swish streaks!',
    controlsHint: 'Drag Backward on Court to Aim & Release to Shoot',
  },
  {
    id: 'minesweeper',
    name: 'Minesweeper',
    genre: 'Puzzle',
    description:
      'Deduce safe squares from number clues, flag hidden mines with touch-friendly Flag mode, and clear the board!',
    controlsHint: 'Tap to Reveal · Toggle Flag Mode for Mines',
  },
  {
    id: 'candy-match',
    name: 'Candy Match',
    genre: 'Puzzle',
    description:
      'Swap glossy jewel candies to line up 3 or more, trigger sparkling cascades, and beat the move target!',
    controlsHint: 'Tap One Candy, Then an Adjacent Candy to Swap',
  },
  {
    id: 'gold-miner',
    name: 'Gold Miner',
    genre: 'Arcade',
    description:
      'Time your swinging steel claw to haul golden nuggets, bright diamonds, and bonus bags before the clock runs out!',
    controlsHint: 'Tap / Click / Space / Down Arrow to Launch Claw',
  },
  {
    id: 'word-guess',
    name: 'Word Guess',
    genre: 'Word',
    description:
      'Crack the secret 5-letter word in 6 tries using crisp color-coded letter clues and the on-screen keyboard!',
    controlsHint: 'Type on Keyboard or Tap On-Screen Letters',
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
  reset_at?: string;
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
  image_url?: string | null;
  image_alt?: string | null;
  image_checked_at?: string | null;
  source_credit?: string | null;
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
  image_url?: string | null;
  image_alt?: string | null;
  source_credit?: string | null;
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

export type SearchResultStatus = 'Product Found' | 'No Product Found';

export interface SearchKeywordRecord {
  id: number;
  keyword: string;
  keyword_normalized: string;
  search_count: number;
  last_result_count: number;
  status: SearchResultStatus;
  category_name: string;
  top_product_id: number | null;
  top_product_name: string;
  first_searched_at: string;
  last_searched_at: string;
}

export interface SearchEventRecord {
  id: number;
  keyword: string;
  keyword_normalized: string;
  result_count: number;
  status: SearchResultStatus;
  category_name: string;
  top_product_id: number | null;
  top_product_name: string;
  searched_at: string;
}

export interface SearchAnalyticsCategoryStat {
  category_name: string;
  search_count: number;
  unique_keywords: number;
}

export interface SearchAnalyticsProductStat {
  product_id: number | null;
  product_name: string;
  category_name: string;
  search_count: number;
}

export interface SearchAnalyticsTrendingItem {
  keyword: string;
  keyword_normalized: string;
  recent_count: number;
  total_count: number;
  status: SearchResultStatus;
  category_name: string;
  last_searched_at: string;
}

export interface AdminSearchAnalyticsPayload {
  storageReady: boolean;
  storageMode: 'supabase-tables' | 'supabase-compat' | 'sqlite';
  summary: {
    total_searches: number;
    successful_searches: number;
    no_result_searches: number;
    unique_keywords: number;
    success_rate: number;
  };
  popular_keywords: SearchKeywordRecord[];
  no_result_keywords: SearchKeywordRecord[];
  trending_searches: SearchAnalyticsTrendingItem[];
  top_products: SearchAnalyticsProductStat[];
  top_categories: SearchAnalyticsCategoryStat[];
  events: SearchEventRecord[];
}

// ================= PLATFORM UPGRADE V2 TYPES =================

export interface WishlistItemRecord {
  product_id: number;
  saved_price: number;
  last_known_stock: number;
  created_at: string;
}

export interface HydratedWishlistItem {
  product_id: number;
  saved_price: number;
  last_known_stock: number;
  created_at: string;
  product: Product | null;
  price_dropped: boolean;
  price_drop_amount: number;
  became_unavailable: boolean;
  back_in_stock: boolean;
  alert_message: string;
}

export interface AdminWishlistAnalyticsItem {
  product_id: number;
  product_name: string;
  category_name: string;
  image_url: string;
  current_price: number;
  stock: number;
  wishlist_count: number;
}

export interface LoyaltyConfig {
  enabled: boolean;
  earn_per_amount: number;
  earn_points: number;
  point_value_amount: number;
  min_redeem_points: number;
  max_redeem_percent: number;
  expiry_days: number;
}

export type LoyaltyTxType = 'earn' | 'redeem' | 'revoke' | 'adjust' | 'referral' | 'expire';

export interface LoyaltyTransaction {
  id: number;
  customer_id: number;
  tx_type: LoyaltyTxType;
  points: number;
  order_id: number | null;
  order_code: string;
  note: string;
  expires_at: string | null;
  idempotency_key: string;
  created_at: string;
}

export interface LoyaltyAccountSummary {
  config: LoyaltyConfig;
  balance_points: number;
  redeemable_value: number;
  lifetime_earned: number;
  lifetime_redeemed: number;
  expiring_soon_points: number;
  transactions: LoyaltyTransaction[];
}

export type ReelSourceType = 'upload' | 'youtube';

export interface ShoppingReel {
  id: number;
  title: string;
  description: string;
  source_type: ReelSourceType;
  video_url: string;
  youtube_id: string;
  thumbnail_url: string;
  product_id: number | null;
  likes_count: number;
  shares_count: number;
  sort_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
  liked_by_me?: boolean;
  product?: Product | null;
}

export type ReviewStatus = 'published' | 'hidden';

export interface ProductReview {
  id: number;
  product_id: number;
  order_id: number;
  order_code: string;
  customer_id: number;
  reviewer_name: string;
  rating: number;
  title: string;
  comment: string;
  photos: string[];
  verified_purchase: boolean;
  status: ReviewStatus;
  reports_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProductReviewSummary {
  average_rating: number;
  total_reviews: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface EligibleReviewOrder {
  order_id: number;
  order_code: string;
  delivered_at: string;
}

export interface ReferralConfig {
  enabled: boolean;
  referrer_reward_points: number;
  referred_reward_points: number;
  min_order_amount: number;
  max_referrals_per_customer: number;
}

export type ReferralStatus = 'pending' | 'rewarded' | 'voided';

export interface ReferralRecord {
  id: number;
  referrer_customer_id: number;
  referred_customer_id: number | null;
  referred_display_name: string;
  referred_email_norm: string;
  referral_code: string;
  qualifying_order_id: number | null;
  qualifying_order_code: string;
  qualifying_order_amount: number;
  status: ReferralStatus;
  referrer_reward_points: number;
  referred_reward_points: number;
  created_at: string;
  rewarded_at: string | null;
}

export interface CustomerReferralSummary {
  config: ReferralConfig;
  referral_code: string;
  total_referrals: number;
  rewarded_count: number;
  pending_count: number;
  total_points_earned: number;
  history: Array<{
    id: number;
    referred_display_name: string;
    order_code: string;
    status: ReferralStatus;
    reward_points: number;
    created_at: string;
    rewarded_at: string | null;
  }>;
}

export interface GrowthTopProductStat {
  product_id: number;
  product_name: string;
  category_name: string;
  image_url: string;
  price: number;
  stock: number;
  count: number;
  revenue?: number;
}

export interface AdminGrowthCenterPayload {
  visitors: {
    online_visitors: number;
    total_unique_visitors: number;
    new_visitors_7d: number;
    returning_visitors_7d: number;
    today_visitors: number;
    weekly_visitors: number;
    monthly_visitors: number;
    total_page_views: number;
  };
  products: {
    total_product_views: number;
    total_cart_additions: number;
    total_wishlist_saves: number;
    most_viewed_products: GrowthTopProductStat[];
    best_selling_products: GrowthTopProductStat[];
    most_wishlisted_products: AdminWishlistAnalyticsItem[];
    top_cart_added_products: GrowthTopProductStat[];
  };
  search: AdminSearchAnalyticsPayload;
  engagement: {
    total_reels: number;
    published_reels: number;
    total_reel_likes: number;
    total_reel_shares: number;
    total_published_reviews: number;
    reported_reviews_count: number;
    avg_store_rating: number;
    total_loyalty_points_outstanding: number;
    total_referrals: number;
    rewarded_referrals: number;
  };
}

export interface AdminLoyaltyOverviewPayload {
  config: LoyaltyConfig;
  referral_config: ReferralConfig;
  totals: {
    total_accounts: number;
    outstanding_points: number;
    lifetime_earned: number;
    lifetime_redeemed: number;
    total_referrals: number;
    rewarded_referrals: number;
    pending_referrals: number;
  };
  recent_transactions: Array<LoyaltyTransaction & { customer_label: string }>;
  referrals: ReferralRecord[];
  wishlist_analytics: AdminWishlistAnalyticsItem[];
}



