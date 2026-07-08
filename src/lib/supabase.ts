// Compat shim: source project imported `supabase` and types from "@/lib/supabase".
// Uses the independent backend directly, with baked publishable fallback so Vercel
// deployments still load products/admin even when environment variables are absent.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { BACKEND_PUBLISHABLE_KEY, BACKEND_URL } from "./backend-config";

const apiUrl = import.meta.env.VITE_SUPABASE_URL || BACKEND_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || BACKEND_PUBLISHABLE_KEY;

export const supabase = createClient<Database>(apiUrl, publishableKey, {
  auth: {
    storage: typeof window !== "undefined" ? window.localStorage : undefined,
    persistSession: true,
    autoRefreshToken: true,
  },
});

export type Product = {
  id: number;
  product_name: string;
  price_before: number | null;
  price_after: number;
  category: string | null;
  subcategory: string | null;
  description: string | null;
  description_ar?: string | null;
  image_url: string | null;
  images?: string[] | null;
  categories?: string[] | null;
  is_archived?: boolean;
  is_limited?: boolean;
  stock_qty?: number | null;
  recommended_ids?: number[] | null;
  created_at?: string;
  // Compat aliases used by some ported components:
  main_image?: string | null;
  price?: number;
  sale_price?: number | null;
  [key: string]: any;
};

export type Category = {
  id: number;
  name: string;
  slug: string;
  image_url?: string | null;
  sort_order?: number;
};

export type Banner = {
  id: number;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  link: string | null;
  active: boolean;
  sort_order: number;
  placement?: string[] | null;
};

export type PromoCode = {
  id: number;
  code: string;
  discount_percent: number;
  discount_amount: number;
  min_order: number;
  active: boolean;
  expires_at: string | null;
  is_hidden?: boolean;
  free_gift?: boolean;
};

export type Order = {
  id: number;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  address: string;
  city: string | null;
  notes: string | null;
  subtotal: number;
  discount: number;
  delivery_fee: number;
  total: number;
  status: string;
  promo_code: string | null;
  items: any;
};

export type Review = {
  id: number;
  name: string;
  rating: number;
  comment: string | null;
  image_url: string | null;
  approved: boolean;
  created_at: string;
};
