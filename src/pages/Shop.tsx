import { useQuery } from "@tanstack/react-query";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { useEffect, useMemo } from "react";
import { supabase, type Product, type Category } from "@/lib/supabase";
import ProductCard from "@/components/ProductCard";
import BannerStrip from "@/components/BannerStrip";
import { optimizeImageUrl, responsiveImageSet, getSizesAttr } from "@/lib/images";

// Cloudflare Proxied Custom Domain Gateway Mapping
const CLOUDFLARE_CDN_HOSTNAME = "https://yummyproductslb.shop";

// Products above the fold get eager-loaded + high fetch priority (LCP win).
// Everything after this stays lazy so we don't stall the initial paint.
const EAGER_LOAD_COUNT = 8;

const GRID_SIZES = getSizesAttr(
  [
    { minWidth: 768, size: "25vw" }, // md: 4 columns
  ],
  "50vw", // mobile: 2 columns
);

export default function Shop() {
  const { category } = useParams();
  const [sp] = useSearchParams();
  const q = sp.get("q")?.toLowerCase() || "";

  // Warm the connection to the image CDN as early as possible so the
  // first product image doesn't pay DNS + TLS handshake cost on top of
  // the request itself.
  useEffect(() => {
    const existing = document.querySelector(
      `link[rel="preconnect"][href="${CLOUDFLARE_CDN_HOSTNAME}"]`,
    );
    if (existing) return;

    const preconnect = document.createElement("link");
    preconnect.rel = "preconnect";
    preconnect.href = CLOUDFLARE_CDN_HOSTNAME;
    preconnect.crossOrigin = "anonymous";
    document.head.appendChild(preconnect);

    const dnsPrefetch = document.createElement("link");
    dnsPrefetch.rel = "dns-prefetch";
    dnsPrefetch.href = CLOUDFLARE_CDN_HOSTNAME;
    document.head.appendChild(dnsPrefetch);

    return () => {
      preconnect.remove();
      dnsPrefetch.remove();
    };
  }, []);

  const { data: cats = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name");
      return (data || []) as Category[];
    },
    staleTime: 5 * 60 * 1000, // categories rarely change; avoid refetch churn
  });

  const catName = cats.find((c) => c.slug === category)?.name;

  const { data: rawProducts = [], isLoading } = useQuery({
    queryKey: ["products", catName || "", q],
    queryFn: async () => {
      // Fetch only non-archived products
      let qy = supabase
        .from("all_products")
        .select("*")
        .eq("is_archived", false)
        .order("product_name")
        .limit(1000);

      if (q) qy = qy.ilike("product_name", `%${q}%`);
      const { data } = await qy;

      let list = (data || []) as Product[];

      // Filter by category
      if (catName) {
        const target = catName.trim().toLowerCase();
        list = list.filter((p) => {
          if ((p.category || "").trim().toLowerCase() === target) return true;
          if ((p.subcategory || "").trim().toLowerCase() === target) return true;
          if (
            Array.isArray(p.categories) &&
            p.categories.some((x) => (x || "").trim().toLowerCase() === target)
          )
            return true;
          return false;
        });
      }
      return list;
    },
    staleTime: 60 * 1000,
  });

  // Zero-Egress Cloudflare Normalization Matrix Layer
  const products = useMemo(() => {
    return rawProducts
      .filter((p) => {
        const n = (p.product_name || "").trim();
        if (!n) return false;
        if (/^[?\s]+$/.test(n)) return false;
        const letters = n.replace(/[^A-Za-z\u0600-\u06FF]/g, "");
        return letters.length >= 2;
      })
      .map((p, index) => {
        // Images already live under /api/public/img/... after migration.
        // We precompute the optimized URL + srcset here once per product list
        // change, instead of re-deriving it on every ProductCard re-render.
        const rawUrl = p.image_url;
        return {
          ...p,
          main_image: optimizeImageUrl(rawUrl, { width: 640, quality: 82, format: "webp" }),
          main_image_avif_srcset: responsiveImageSet(
            rawUrl,
            [320, 480, 640, 960, 1280],
            "avif",
            75,
          ),
          main_image_webp_srcset: responsiveImageSet(
            rawUrl,
            [320, 480, 640, 960, 1280],
            "webp",
            82,
          ),
          main_image_fallback: optimizeImageUrl(rawUrl, {
            width: 640,
            quality: 85,
            format: "jpeg",
          }),
          main_image_original: rawUrl,
          main_image_sizes: GRID_SIZES,
          // First N cards render above the fold on most viewports: load them
          // eagerly with high fetch priority; everything else stays lazy.
          image_eager: index < EAGER_LOAD_COUNT,
        };
      });
  }, [rawProducts]);

  const title = catName || (q ? `Search: ${q}` : "All Products");

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <BannerStrip placement="shop" />
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <Link
          to="/shop"
          className={`btn-pill text-sm px-4 py-1.5 ${!category ? "bg-pink-600 text-white" : "border border-pink-300 text-pink-700 hover:bg-pink-50"}`}
        >
          All
        </Link>
        {cats.map((c) => (
          <Link
            key={c.id}
            to={`/shop/${c.slug}`}
            className={`btn-pill text-sm px-4 py-1.5 ${category === c.slug ? "bg-pink-600 text-white" : "border border-pink-300 text-pink-700 hover:bg-pink-50"}`}
          >
            {c.name}
          </Link>
        ))}
      </div>
      <h1 className="font-display text-3xl font-bold mb-6">{title}</h1>
      {isLoading ? (
        <div className="text-center py-20 text-gray-500">Loading…</div>
      ) : products.length === 0 ? (
        <div className="text-center py-20 text-gray-500">No products found.</div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {products.map((p) => (
            <ProductCard
              key={p.id}
              p={p}
              // The logic for out-of-stock visibility is handled inside your ProductCard
              // component, which receives the full product object (including stock_qty).
              // p now also carries main_image_avif_srcset / main_image_webp_srcset /
              // main_image_fallback / main_image_original / main_image_sizes / image_eager
              // so ProductCard can render a <picture> with AVIF -> WebP -> JPEG fallback
              // and an onError handler that never dead-ends on a broken image.
            />
          ))}
        </div>
      )}
    </div>
  );
}
