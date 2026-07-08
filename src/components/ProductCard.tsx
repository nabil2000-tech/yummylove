import { Link } from "react-router-dom";
import { ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { memo, useState } from "react";
import { cart } from "@/lib/cart";
import type { Product } from "@/lib/supabase";

type Props = {
  p: Product;
  /**
   * Pass true for cards in the first visible row (e.g. index < 4 on a grid)
   * so the browser fetches them eagerly and at highest priority.
   */
  priority?: boolean;
};

function ProductCardImpl({ p, priority = false }: Props) {
  const onSale = p.price_before && Number(p.price_before) > Number(p.price_after);
  const tracked = p.stock_qty != null;
  const out = tracked && (p.stock_qty || 0) <= 0;
  const low = tracked && !out && (p.stock_qty || 0) < 5;

  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  const hasValidImage = !!p.image_url && !hasError;

  return (
    <div
      className={`group bg-white rounded-2xl overflow-hidden border border-pink-100 hover:border-pink-300 hover:shadow-lg transition-all duration-300 flex flex-col [content-visibility:auto] [contain-intrinsic-size:0_360px] ${
        out ? "opacity-75" : ""
      }`}
    >
      <Link
        to={`/product/${p.id}`}
        className="block relative aspect-square bg-pink-50 overflow-hidden"
      >
        {hasValidImage ? (
          <>
            {/* CSS-only Skeleton Loader: Zero network requests, instant paint */}
            {!isLoaded && <div className="absolute inset-0 bg-pink-100/50 animate-pulse" />}

            {/* Direct CDN Image with Native Browser Optimizations */}
            <img
              src={p.image_url}
              alt={p.product_name}
              loading={priority ? "eager" : "lazy"}
              // @ts-expect-error - Valid HTML, not yet in all React typings
              fetchpriority={priority ? "high" : "auto"}
              decoding="async"
              onLoad={() => setIsLoaded(true)}
              onError={() => setHasError(true)}
              className={`absolute inset-0 w-full h-full object-cover transition-all duration-500 will-change-transform ${
                isLoaded ? "opacity-100" : "opacity-0"
              } ${out ? "grayscale" : "group-hover:scale-105"}`}
            />
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-pink-400 text-xs font-medium bg-pink-50/50">
            {hasError ? "Image unavailable" : "No image"}
          </div>
        )}

        {/* Sale and Limited Badges */}
        {onSale && (
          <span className="absolute top-3 left-3 bg-pink-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md tracking-wide z-10">
            SALE
          </span>
        )}
        {p.is_limited && (
          <span className="absolute top-3 right-3 bg-amber-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md tracking-wide z-10">
            LIMITED
          </span>
        )}

        {/* Out of Stock Overlay */}
        {out && (
          <div className="absolute inset-0 bg-black/40 text-white flex items-center justify-center font-bold tracking-widest text-sm backdrop-blur-[2px] z-20">
            OUT OF STOCK
          </div>
        )}
      </Link>

      <div className="p-4 flex-1 flex flex-col">
        <Link
          to={`/product/${p.id}`}
          className="font-medium text-sm line-clamp-2 hover:text-pink-600 mb-1.5 transition-colors"
        >
          {p.product_name}
        </Link>

        <div className="flex items-baseline gap-2 mb-2.5">
          <span className="font-display font-bold text-lg text-pink-600">
            ${Number(p.price_after).toFixed(2)}
          </span>
          {onSale && (
            <span className="text-xs text-gray-400 line-through font-medium">
              ${Number(p.price_before).toFixed(2)}
            </span>
          )}
        </div>

        {/* Stock Status Indicator */}
        {tracked && !out && (
          <div
            className={`text-xs mb-3 font-semibold ${low ? "text-amber-600" : "text-green-600"}`}
          >
            {low ? `Only ${p.stock_qty} left!` : `In stock: ${p.stock_qty}`}
          </div>
        )}

        <button
          disabled={out}
          onClick={(e) => {
            e.preventDefault(); // Prevent accidental navigation if nested in Link
            cart.add(p);
            toast.success(`${p.product_name} added to cart`);
          }}
          className={`mt-auto w-full text-sm font-semibold py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
            out
              ? "bg-gray-100 text-gray-400 cursor-not-allowed"
              : "bg-black text-white hover:bg-pink-600 hover:shadow-md"
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          {out ? "Out of stock" : "Add to cart"}
        </button>
      </div>
    </div>
  );
}

// Simplified memoization: Only checks the exact primitive values needed
// for display, making the equality check lightning fast.
const ProductCard = memo(ProductCardImpl, (prev, next) => {
  return (
    prev.p.id === next.p.id &&
    prev.p.price_after === next.p.price_after &&
    prev.p.price_before === next.p.price_before &&
    prev.p.stock_qty === next.p.stock_qty &&
    prev.p.image_url === next.p.image_url &&
    prev.priority === next.priority
  );
});

export default ProductCard;
