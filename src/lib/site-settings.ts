import { useQuery } from "@tanstack/react-query";
import { supabase } from "./supabase";

export type SiteSettings = {
  logo_url?: string;
  facebook_url?: string;
  instagram_url?: string;
  tiktok_url?: string;
  whatsapp_url?: string;
  whatsapp_number?: string;
  contact_email?: string;
  contact_phone?: string;
  contact_address?: string;
  about_text?: string;
  flash_sale_ends_at?: string;
  flash_sale_title?: string;
  flash_sale_subtitle?: string;
  free_gift_enabled?: string;
  free_gift_product_id?: string;
  free_gift_threshold?: string;
};

const DEFAULTS: SiteSettings = {
  logo_url: "/logo.png",
  facebook_url: "https://www.facebook.com/yummmy.lb",
  instagram_url: "https://www.instagram.com/yummyproducts.lb/",
  tiktok_url: "https://www.tiktok.com/@yummylb",
  whatsapp_number: "96176477025",
  whatsapp_url: "https://wa.me/96176477025",
  contact_email: "yummyproducts.lb@gmail.com",
  contact_phone: "+961 76 477 025",
  contact_address: "Antelias, Lebanon",
  about_text:
    "Not just yummy for food. Our Yummy is for yummy products for your yummy body. We are an online business based in Antelias, offering body and facial care including makhmaria, body oils, bath bombs, and much more.",
  flash_sale_title: "Flash Sale Up to 60%",
  flash_sale_subtitle: "Exclusive Flash Sale — Shop NOW and enjoy amazing discounts.",
  free_gift_enabled: "true",
  free_gift_threshold: "50",
};

export function useSiteSettings() {
  const { data } = useQuery({
    queryKey: ["site-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("site_settings").select("key,value");
      if (error) return {} as any; // table may not exist yet — fall back to defaults
      const obj: any = {};
      (data || []).forEach((r: any) => (obj[r.key] = r.value));
      return obj as SiteSettings;
    },
    retry: false,
  });
  return { ...DEFAULTS, ...(data || {}) } as SiteSettings;
}

export async function saveSetting(key: string, value: string) {
  return supabase.from("site_settings").upsert({ key, value }, { onConflict: "key" });
}
