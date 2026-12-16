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
    id: 'snake',
    name: 'Snake Classic',
    genre: 'Arcade',
    description: 'Steer the emerald serpent to collect golden fruit without hitting walls or your own tail.',
    controlsHint: 'Arrow Keys, WASD, or On-Screen Pad',
  },
  {
    id: 'brick-breaker',
    name: 'Brick Breaker',
    genre: 'Arcade',
    description: 'Bounce the energy orb with your paddle to clear all emerald and gold brick tiers.',
    controlsHint: 'Mouse, Touch Drag, or Left/Right Arrows',
  },
  {
    id: '2048',
    name: '2048 Slide',
    genre: 'Puzzle',
    description: 'Slide and merge matching numbered tiles across the 4x4 grid to forge the 2048 tile.',
    controlsHint: 'Arrow Keys, Swipe, or Direction Buttons',
  },
  {
    id: 'flappy-genie',
    name: 'Genie Hop',
    genre: 'Reflex',
    description: 'Time every tap to glide safely between stacked emerald pillars and beat your best streak.',
    controlsHint: 'Space, Click, or Tap Anywhere',
  },
  {
    id: 'memory-match',
    name: 'Memory Match',
    genre: 'Brain',
    description: 'Flip cards and match all 8 pairs in the fewest moves and shortest time.',
    controlsHint: 'Click or Tap Any Card',
  },
  {
    id: 'tic-tac-toe',
    name: 'Tic-Tac-Toe AI',
    genre: 'Strategy',
    description: 'Challenge an adaptive tactical bot or switch to local 2-player mode on the same device.',
    controlsHint: 'Click or Tap Any Open Square',
  },
  {
    id: 'whack-a-mole',
    name: 'Whack-a-Target',
    genre: 'Reflex',
    description: 'Strike popping gold targets inside the 3x3 arena before the 30-second clock expires.',
    controlsHint: 'Click or Tap Active Targets',
  },
  {
    id: 'space-shooter',
    name: 'Space Defender',
    genre: 'Action',
    description: 'Pilot the Genie starfighter, dodge incoming meteors, and blast enemy squadrons.',
    controlsHint: 'Arrow Keys / Touch Controls + Auto or Space Fire',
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

