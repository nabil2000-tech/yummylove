import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase, type Banner } from "@/lib/supabase";

type Placement = "home" | "shop" | "product" | "cart" | "checkout";

export default function BannerStrip({ placement }: { placement?: Placement }) {
  const { data: banners = [] } = useQuery({
    queryKey: ["banners"],
    queryFn: async () => {
      const { data } = await supabase
        .from("banners")
        .select("*")
        .eq("active", true)
        .order("sort_order", { ascending: true });
      return (data || []) as Banner[];
    },
  });

  const visible = banners.filter((b) => {
    if (!placement) return true;
    const list = (b as any).placement as string[] | null | undefined;
    if (!list || list.length === 0) return true;
    return list.includes(placement);
  });

  if (!visible.length) return null;
  return (
    <div className="space-y-3 mb-4">
      {visible.map((b) => {
        const inner = (
          <div className="relative w-full rounded-2xl overflow-hidden bg-pink-50 border border-pink-200 group">
            {b.image_url && (
              <img
                src={b.image_url}
                alt={b.title}
                className="w-full h-auto max-h-[280px] md:max-h-[360px] object-contain bg-pink-50"
                loading="lazy"
              />
            )}
            {(b.title || b.subtitle) && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 text-white">
                {b.title && <div className="font-semibold text-sm md:text-base">{b.title}</div>}
                {b.subtitle && <div className="text-xs md:text-sm opacity-90">{b.subtitle}</div>}
              </div>
            )}
          </div>
        );
        return b.link ? (
          <Link key={b.id} to={b.link.startsWith("http") ? "/shop" : b.link} className="block">
            {inner}
          </Link>
        ) : (
          <div key={b.id}>{inner}</div>
        );
      })}
    </div>
  );
}
