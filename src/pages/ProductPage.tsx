import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useEffect, useMemo, useState, useCallback } from "react";
import { toast } from "sonner";
import { Minus, Plus, ShoppingCart, Sparkles, Gem, Wallet, Heart } from "lucide-react";
import { supabase, type Product } from "@/lib/supabase";
import { cart } from "@/lib/cart";
import { cleanText } from "@/lib/clean";
import { optimizeImageUrl } from "@/lib/images";
import ProductGallery from "@/components/ProductGallery";
import BannerStrip from "@/components/BannerStrip";

/**
 * DESCRIPTION DE-DUPLICATION
 * Some records in `all_products` have descriptions that were saved twice
 * (the same paragraph appended to itself, or the same sentence repeated
 * back to back). `cleanText` only strips markup/whitespace — it doesn't
 * know about repeated content — so we defensively collapse duplicate
 * paragraphs and duplicate sentences here before rendering.
 */
function dedupeDescription(raw: string): string {
  if (!raw) return "";

  // 1) Collapse the whole string if it's literally the same half repeated,
  //    e.g. "Soft cotton tee.Soft cotton tee." or with a separating space.
  const trimmed = raw.trim();
  const half = Math.floor(trimmed.length / 2);
  if (half > 0) {
    const firstHalf = trimmed.slice(0, half).trim();
    const secondHalf = trimmed.slice(trimmed.length % 2 === 0 ? half : half + 1).trim();
    if (firstHalf.length > 0 && firstHalf === secondHalf) {
      return dedupeDescription(firstHalf);
    }
  }

  // 2) Collapse duplicate paragraphs (split on blank lines / newlines).
  const paragraphs = trimmed
    .split(/\n{1,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const seenParagraphs = new Set<string>();
  const uniqueParagraphs: string[] = [];
  for (const para of paragraphs) {
    const key = para.toLowerCase();
    if (!seenParagraphs.has(key)) {
      seenParagraphs.add(key);
      uniqueParagraphs.push(para);
    }
  }

  // 3) Within each paragraph, collapse duplicate sentences.
  const deduped = uniqueParagraphs.map((para) => {
    const sentences = para.split(/(?<=[.!?])\s+/).filter(Boolean);
    const seenSentences = new Set<string>();
    const uniqueSentences: string[] = [];
    for (const s of sentences) {
      const key = s.trim().toLowerCase();
      if (!seenSentences.has(key)) {
        seenSentences.add(key);
        uniqueSentences.push(s);
      }
    }
    return uniqueSentences.join(" ");
  });

  return deduped.join("\n\n");
}

/**
 * LOYALTY ENGINE
 * Rule: 1 point earned per $1 of price_after (rounded down, per unit-accurate total).
 * Rule: every 150 points = $1.00 cashback credited to wallet.
 * i.e. cashback rate = points / 150, expressed to the cent.
 */
const POINTS_PER_DOLLAR = 1;
const POINTS_PER_CASHBACK_DOLLAR = 150;

function calculateLoyalty(unitPrice: number, quantity: number) {
  const safePrice = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0;
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;

  const orderTotal = safePrice * safeQty;
  const pointsEarned = Math.floor(orderTotal * POINTS_PER_DOLLAR);
  const cashbackValue = pointsEarned / POINTS_PER_CASHBACK_DOLLAR;

  const pointsIntoCurrentTier = pointsEarned % POINTS_PER_CASHBACK_DOLLAR;
  const pointsToNextCashback =
    pointsEarned > 0 && pointsIntoCurrentTier === 0
      ? 0
      : POINTS_PER_CASHBACK_DOLLAR - pointsIntoCurrentTier;
  const progressPct = (pointsIntoCurrentTier / POINTS_PER_CASHBACK_DOLLAR) * 100;

  return {
    orderTotal,
    pointsEarned,
    cashbackValue,
    pointsToNextCashback,
    progressPct,
  };
}

// High-performance optimized image component
function OptimizedProductImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState(false);

  return (
    <div
      className={`${className} relative overflow-hidden bg-gradient-to-br from-pink-100 to-pink-50`}
    >
      {!isLoaded && !error && (
        <div className="absolute inset-0 bg-gradient-to-br from-pink-100 to-pink-50 animate-pulse" />
      )}
      <img
        src={src}
        alt={alt}
        onLoad={() => setIsLoaded(true)}
        onError={() => setError(true)}
        className={`w-full h-full object-contain transition-opacity duration-300 ${
          isLoaded ? "opacity-100" : "opacity-0"
        }`}
        loading="eager"
        decoding="async"
        fetchPriority="high"
      />
    </div>
  );
}

export default function ProductPage() {
  const { id } = useParams();
  const [qty, setQty] = useState(1);
  const [isWishlisted, setIsWishlisted] = useState(false);

  // Optimized query with instant caching
  const {
    data: p,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["product", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("all_products")
        .select(
          `
          id, product_name, price_before, price_after, category, 
          subcategory, description, images, image_url, is_limited, stock_qty
        `,
        )
        .eq("id", Number(id))
        .single();

      if (error) throw error;
      return data as Product;
    },
    enabled: !!id && !Number.isNaN(Number(id)),
    staleTime: 1000 * 60 * 60,
    gcTime: 1000 * 60 * 60,
    refetchOnWindowFocus: false,
  });

  // Reset quantity whenever the viewed product changes
  useEffect(() => {
    setQty(1);
    setIsWishlisted(false);
  }, [id]);

  const unitPrice = p ? Number(p.price_after) || 0 : 0;
  const stockQty = p?.stock_qty != null ? Number(p.stock_qty) || 0 : null;
  const tracked = stockQty != null;
  const outOfStock = tracked && stockQty <= 0;
  const lowStock = tracked && !outOfStock && stockQty < 5;

  // Keep qty within [1, stockQty] any time stock data or qty changes
  useEffect(() => {
    if (tracked && stockQty > 0) {
      setQty((q) => Math.min(Math.max(1, q), stockQty));
    }
  }, [tracked, stockQty]);

  // Memoized loyalty calculation
  const loyalty = useMemo(() => calculateLoyalty(unitPrice, qty), [unitPrice, qty]);

  // Memoized description deduplication
  const desc = useMemo(() => {
    const cleaned = cleanText(p?.description ?? "");
    return dedupeDescription(cleaned);
  }, [p?.description]);

  // Memoized image optimization
  const images = useMemo(
    () =>
      (p?.images && p.images.length
        ? p.images.map((url) => optimizeImageUrl(url, { width: 960, quality: 82 }))
        : p?.image_url
          ? [optimizeImageUrl(p.image_url, { width: 960, quality: 82 })]
          : []) as string[],
    [p?.images, p?.image_url],
  );

  // Memoized quantity handlers to prevent lag
  const handleDecreaseQty = useCallback(() => {
    setQty((q) => Math.max(1, q - 1));
  }, []);

  const handleIncreaseQty = useCallback(() => {
    setQty((q) => (tracked ? Math.min(stockQty || q + 1, q + 1) : q + 1));
  }, [tracked, stockQty]);

  // Memoized add to cart handler
  const handleAddToCart = useCallback(() => {
    if (!p) return;
    cart.add(p, qty);
    toast.success(`Added ${qty} to cart · +${loyalty.pointsEarned} points earned`);
  }, [p, qty, loyalty.pointsEarned]);

  // Memoized wishlist toggle
  const handleWishlistToggle = useCallback(() => {
    setIsWishlisted((prev) => !prev);
    toast.success(isWishlisted ? "Removed from wishlist" : "Added to wishlist");
  }, [isWishlisted]);

  // Loading state with optimized skeleton
  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center bg-gradient-to-b from-[#fff7f9] to-[#fdeef2]">
        <style>{`
          @keyframes spin {
            to { transform: rotate(360deg); }
          }
          .spinner {
            animation: spin 1s linear infinite;
            will-change: transform;
          }
        `}</style>
        <div className="spinner h-10 w-10 rounded-full border-2 border-[#f7dbe6] border-t-[#f2a8c2]" />
      </div>
    );
  }

  // Error state
  if (isError || !p) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center bg-gradient-to-b from-[#fff7f9] to-[#fdeef2] text-center px-6">
        <div className="mb-4 h-px w-10 bg-gradient-to-r from-transparent via-[#f2a8c2] to-transparent" />
        <h1 className="text-2xl font-semibold text-[#6b4a58]">Product not found</h1>
        <p className="mt-2 text-[#a98a97]">This item may have been removed or is unavailable.</p>
        <Link
          to="/shop"
          className="mt-6 inline-flex items-center text-sm font-medium text-[#c9738f] hover:text-[#a8567a] transition-colors active:scale-95"
        >
          ← Back to shop
        </Link>
      </div>
    );
  }

  const priceBefore = Number(p.price_before) || 0;
  const onSale = priceBefore > 0 && priceBefore > unitPrice;
  const discountPct = onSale ? Math.round(((priceBefore - unitPrice) / priceBefore) * 100) : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fff7f9] to-[#fdeef2]">
      <style>{`
        * {
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }
        button, a {
          transition: all 150ms cubic-bezier(0.4, 0, 0.2, 1);
        }
        button:active {
          transform: scale(0.98);
        }
        img {
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
        }
        .progress-bar {
          transition: width 500ms cubic-bezier(0.4, 0, 0.2, 1);
          will-change: width;
        }
      `}</style>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <BannerStrip placement="product" />

        <Link
          to="/shop"
          className="inline-flex items-center text-sm font-medium text-[#c9738f] hover:text-[#a8567a] transition-colors active:scale-95"
        >
          ← Back to shop
        </Link>

        <div className="grid md:grid-cols-2 gap-8 md:gap-12 mt-6">
          {/* Gallery */}
          <div className="relative">
            <div className="rounded-2xl overflow-hidden border border-[#f7dbe6] bg-white/70 backdrop-blur-sm shadow-[0_6px_28px_rgba(230,140,170,0.14)]">
              <ProductGallery images={images} alt={p.product_name} />
            </div>

            {p.is_limited && (
              <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-gradient-to-r from-[#e78aab] to-[#f6b9d1] text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-md shadow-[#f2a8c2]/30 z-10 animate-in fade-in slide-in-from-left-3 duration-300">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                Limited Edition
              </span>
            )}

            {onSale && discountPct > 0 && (
              <span className="absolute top-3 right-3 inline-flex items-center gap-1 bg-[#4a3540] text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-md z-10 animate-in fade-in slide-in-from-right-3 duration-300">
                -{discountPct}%
              </span>
            )}

            {/* Wishlist Button */}
            <button
              onClick={handleWishlistToggle}
              className="absolute bottom-3 right-3 p-3 rounded-full bg-white/80 backdrop-blur-sm border border-[#f7dbe6] shadow-md hover:bg-white hover:shadow-lg transition-all active:scale-95 z-10"
              aria-label="Add to wishlist"
            >
              <Heart
                className={`w-5 h-5 transition-all ${
                  isWishlisted ? "fill-[#e78aab] text-[#e78aab]" : "text-[#c9738f]"
                }`}
              />
            </button>
          </div>

          {/* Details */}
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#c98aa0]">
              {p.subcategory || p.category}
            </div>

            <h1 className="font-display text-3xl md:text-4xl font-bold mt-2 text-[#4a3540] leading-tight">
              {p.product_name}
            </h1>

            {/* Price Section */}
            <div className="mt-4 flex items-baseline gap-3">
              <span className="font-display font-bold text-3xl bg-gradient-to-r from-[#e78aab] to-[#c9738f] bg-clip-text text-transparent">
                ${unitPrice.toFixed(2)}
              </span>

              {onSale && (
                <span className="text-[#c7b3ba] line-through text-lg">
                  ${priceBefore.toFixed(2)}
                </span>
              )}
            </div>

            {/* Stock Status */}
            {tracked && (
              <div className="mt-3 text-sm">
                {outOfStock ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbe4e4] px-3 py-1 font-semibold text-[#b5566a]">
                    Out of stock
                  </span>
                ) : lowStock ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fdf0dd] px-3 py-1 font-semibold text-[#b5834a] animate-pulse">
                    Only {stockQty} left in stock!
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf5ec] px-3 py-1 font-medium text-[#5f9e73]">
                    In stock ({stockQty})
                  </span>
                )}
              </div>
            )}

            {/* Description */}
            {desc && (
              <p className="mt-6 text-[#7d6a72] whitespace-pre-line leading-relaxed text-sm">
                {desc}
              </p>
            )}

            {/* Quantity + Add to cart */}
            <div className="mt-8 flex items-center gap-4 flex-wrap">
              <div className="flex items-center rounded-full border border-[#f2c4d6] bg-white/70 backdrop-blur-sm shadow-sm">
                <button
                  onClick={handleDecreaseQty}
                  disabled={qty <= 1}
                  className="p-2.5 text-[#c9738f] hover:text-[#a8567a] transition-colors disabled:opacity-30 disabled:cursor-not-allowed active:scale-95"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <span
                  className="px-4 font-semibold text-[#4a3540] tabular-nums min-w-[3rem] text-center"
                  aria-live="polite"
                >
                  {qty}
                </span>

                <button
                  onClick={handleIncreaseQty}
                  disabled={tracked && qty >= (stockQty || 0)}
                  className="p-2.5 text-[#c9738f] hover:text-[#a8567a] transition-colors disabled:opacity-30 disabled:cursor-not-allowed active:scale-95"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                disabled={outOfStock}
                onClick={handleAddToCart}
                className={`inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold text-white transition-all active:scale-95 ${
                  outOfStock
                    ? "bg-[#f2c4d6] cursor-not-allowed opacity-60"
                    : "bg-gradient-to-r from-[#e78aab] to-[#c9738f] hover:shadow-lg hover:shadow-[#f2a8c2]/40 hover:-translate-y-0.5"
                }`}
              >
                <ShoppingCart className="w-5 h-5" />
                {outOfStock ? "Out of stock" : "Add to cart"}
              </button>
            </div>

            {/* LOYALTY / CASHBACK CARD */}
            <div className="mt-8 rounded-2xl border border-[#f7dbe6] bg-white/80 backdrop-blur-sm p-5 sm:p-6 shadow-[0_4px_24px_rgba(230,140,170,0.10)]">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#f6b9d1] to-[#e78aab] shadow-sm shadow-[#f2a8c2]/40 shrink-0">
                  <Gem className="w-[18px] h-[18px] text-white" />
                </div>
                <h3 className="text-sm font-semibold uppercase tracking-[0.16em] text-[#c98aa0]">
                  Rewards on this order
                </h3>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <div className="text-2xl font-bold text-[#4a3540] tabular-nums">
                    {loyalty.pointsEarned.toLocaleString()}
                  </div>
                  <div className="text-xs text-[#a98a97] mt-0.5">
                    points earned ({POINTS_PER_DOLLAR} pt / $1 spent)
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-1.5 text-2xl font-bold text-[#4a3540] tabular-nums">
                    <Wallet className="w-5 h-5 text-[#c9738f] shrink-0" />$
                    {loyalty.cashbackValue.toFixed(2)}
                  </div>
                  <div className="text-xs text-[#a98a97] mt-0.5">cashback added to wallet</div>
                </div>
              </div>

              {/* Progress toward next $1 cashback increment */}
              <div className="mt-5">
                <div className="flex items-center justify-between text-xs text-[#a98a97] mb-1.5">
                  <span>Progress to next $1 cashback</span>
                  <span className="tabular-nums font-semibold">
                    {loyalty.pointsToNextCashback === 0
                      ? "Unlocked! 🎉"
                      : `${loyalty.pointsToNextCashback} pts to go`}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#fbe6ee] overflow-hidden">
                  <div
                    className="progress-bar h-full rounded-full bg-gradient-to-r from-[#f6b9d1] to-[#e78aab]"
                    style={{
                      width: `${Math.min(100, Math.max(0, loyalty.progressPct))}%`,
                    }}
                  />
                </div>
              </div>

              <p className="mt-4 text-[11px] leading-relaxed text-[#b7a2ac]">
                Earn {POINTS_PER_DOLLAR} point for every $1 spent. Every{" "}
                {POINTS_PER_CASHBACK_DOLLAR} points converts to $1.00 in wallet cashback — for
                example, a $150 purchase earns 150 points, worth $1.00 back automatically.
              </p>
            </div>

            {/* Related Info */}
            <div className="mt-8 pt-6 border-t border-[#f2c4d6]">
              <p className="text-xs text-[#a98a97] leading-relaxed">
                <span className="font-semibold text-[#7d6a72]">Premium Quality:</span> All products
                are handcrafted with premium ingredients sourced from Lebanon. We guarantee
                authenticity and excellence in every order.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
