import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase, type Category, type Product } from "@/lib/supabase";
import ProductCard from "@/components/ProductCard";
import CountdownTimer from "@/components/CountdownTimer";
import Reviews from "@/components/Reviews";
import BannerStrip from "@/components/BannerStrip";
import { useSiteSettings } from "@/lib/site-settings";

// Hoisted so this array isn't rebuilt on every render — it never changes.
const DELIVERY_PERKS = [
  { icon: "✨", t: "Delivery all over Lebanon", d: "Flat $4 anywhere" },
  { icon: "🚚", t: "Free Delivery", d: "On orders over $100" },
  { icon: "🎁", t: "Free Gift", d: "On orders over $50" },
];

export default function Home() {
  const settings = useSiteSettings();

  // 1. High-Performance Cache Category Query (Strict columns to minimize egress)
  const { data: cats = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase
        .from("categories")
        .select("id, name, slug, image_url")
        .order("sort_order", { ascending: true })
        .order("name");
      return (data || []) as Category[];
    },
    staleTime: 1000 * 60 * 60, // 1 Hour Client Side Cache Window
    gcTime: 1000 * 60 * 60 * 24, // Keep in memory for 24 hours to prevent network egress
  });

  // 2. High-Performance Cached Featured Products Query
  const { data: featured = [] } = useQuery({
    queryKey: ["featured"],
    queryFn: async () => {
      const { data } = await supabase
        .from("all_products")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20); // Firm upper limit protects network payload
      return (data || []) as Product[];
    },
    staleTime: 1000 * 60 * 30, // 30-minute absolute cache lock
    gcTime: 1000 * 60 * 60,
  });

  // Filtering + slicing re-ran on every render before (including on every
  // keystroke/click anywhere in the tree) even though `featured` rarely
  // changes. Memoized so it only recomputes when the query result changes.
  const cleanFeatured = useMemo(
    () =>
      featured
        .filter((p) => {
          if (p.is_archived) return false;
          const n = (p.product_name || "").trim();
          if (!n) return false;
          if (/^[?\s]+$/.test(n)) return false;
          const letters = n.replace(/[^A-Za-z\u0600-\u06FF]/g, "");
          return letters.length >= 2;
        })
        .slice(0, 8),
    [featured],
  );

  return (
    <div className="relative w-full overflow-hidden select-none">
      <BannerStrip placement="home" />

      {/* Promo Banner 1 — Flash sale with countdown */}
      <section className="relative overflow-hidden bg-gradient-to-br from-pink-500 via-pink-400 to-rose-400 text-white animate-fade-in">
        {/* Cinematic Animated CSS Background Mesh Overlay */}
        <div
          className="absolute inset-0 opacity-20 pointer-events-none animate-pulse duration-[8000ms]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 30%, white 1px, transparent 1px), radial-gradient(circle at 80% 70%, white 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        <div className="relative max-w-7xl mx-auto px-4 py-14 md:py-20 text-center flex flex-col items-center justify-center transition-all duration-700 ease-out">
          <div className="inline-block bg-black/80 backdrop-blur-md px-4 py-1.5 rounded-full text-xs font-bold tracking-widest uppercase mb-4 shadow-xl hover:scale-105 transition-all duration-300">
            ⚡ Flash Sale
          </div>

          <h1 className="font-display text-4xl md:text-6xl font-extrabold italic drop-shadow-md tracking-tight active:scale-[0.99] transition-transform duration-300">
            Up to 60% OFF
          </h1>

          <p className="mt-3 text-lg md:text-xl opacity-95 max-w-md md:max-w-xl leading-relaxed font-light">
            Ends in — grab your favorites before it's gone!
          </p>

          <div className="mt-6 transform hover:scale-[1.02] transition-transform duration-500">
            {/* settings can be undefined on first paint before site settings load —
                guarding with optional chaining prevents a hard crash here. */}
            <CountdownTimer targetIso={settings?.flash_sale_ends_at} />
          </div>

          <Link
            to="/shop"
            className="mt-8 inline-block bg-black text-white px-9 py-3.5 rounded-full font-semibold shadow-2xl hover:bg-zinc-900 hover:shadow-pink-500/20 active:scale-95 transition-all duration-300 tracking-wide"
          >
            Shop the Sale →
          </Link>
        </div>
      </section>

      {/* Promo Banner 2 — Delivery info */}
      <section className="bg-[var(--color-pink-bg)] border-y border-pink-200/60 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
          {DELIVERY_PERKS.map((x) => (
            <div
              key={x.t}
              className="bg-white rounded-2xl p-4 shadow-sm border border-pink-100/70 hover:shadow-md hover:border-pink-300/50 transition-all duration-300 transform hover:-translate-y-0.5 group"
            >
              <div className="text-3xl transition-transform duration-300 group-hover:scale-110">
                {x.icon}
              </div>
              <div className="font-display font-bold mt-1 text-zinc-800">{x.t}</div>
              <div className="text-xs text-gray-500 mt-0.5">{x.d}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="max-w-7xl mx-auto px-4 py-12">
        <h2 className="font-display text-3xl font-bold text-center mb-8 tracking-tight text-zinc-900">
          Shop by Category
        </h2>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-4">
          {cats.map((c: any) => (
            <Link
              key={c?.id || c?.slug}
              to={`/shop/${c?.slug || ""}`}
              className="group text-center block"
            >
              <div className="aspect-square rounded-full bg-pink-50/50 overflow-hidden border-4 border-pink-100 group-hover:border-pink-400 group-hover:shadow-lg transition-all duration-500 flex items-center justify-center transform group-hover:scale-105">
                {c?.image_url ? (
                  <img
                    src={c.image_url}
                    alt={c?.name || ""}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <span className="text-pink-600 font-display font-semibold text-sm md:text-base px-2 break-words">
                    {c?.name || ""}
                  </span>
                )}
              </div>
              <div className="mt-2.5 font-medium text-sm text-zinc-700 group-hover:text-pink-600 transition-colors duration-300">
                {c?.name || ""}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* New arrivals */}
      <section className="max-w-7xl mx-auto px-4 py-12">
        <div className="flex items-end justify-between mb-6">
          <h2 className="font-display text-3xl font-bold tracking-tight text-zinc-900">
            New Arrivals
          </h2>
          <Link
            to="/shop"
            className="text-pink-600 font-medium hover:text-pink-700 hover:underline transition-colors duration-200 text-sm md:text-base"
          >
            View all →
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {cleanFeatured.map((p) => (
            <div key={p.id} className="transform hover:-translate-y-1 transition-all duration-300">
              <ProductCard p={p} />
            </div>
          ))}
        </div>
      </section>

      <Reviews />
    </div>
  );
}
