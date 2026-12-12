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
