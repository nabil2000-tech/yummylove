import { useEffect, useState } from "react";
import { cart } from "@/lib/cart";
import { type Product } from "@/lib/supabase";

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

export default function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const [qty, setQty] = useState(1);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    if (product) {
      setIsAnimating(true);
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [product]);

  if (!product) return null;

  const image = product.image_url;
  const sale = product.price_after;
  const original = product.price_before;

  const handleClose = () => {
    setIsAnimating(false);
    setTimeout(onClose, 150);
  };

  const handleAddToCart = () => {
    cart.add(product, qty);
    handleClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-10">
      <div
        className={`absolute inset-0 bg-neutral-950/40 backdrop-blur-md transition-opacity duration-300 ${
          isAnimating ? "opacity-100" : "opacity-0"
        }`}
        onClick={handleClose}
      />
      <div
        className={`relative bg-white w-full max-w-4xl rounded-[28px] overflow-hidden shadow-2xl border border-neutral-100 grid md:grid-cols-2 transition-all duration-300 transform ease-out ${
          isAnimating ? "scale-100 opacity-100" : "scale-95 opacity-0"
        }`}
      >
        <div className="relative bg-neutral-50 aspect-square md:aspect-auto flex items-center justify-center border-b md:border-b-0 md:border-r border-neutral-100 p-6">
          {image ? (
            <img
              src={image}
              alt={product.product_name}
              className="w-full h-full object-contain max-h-[400px] select-none"
            />
          ) : (
            <span className="text-neutral-300 text-sm">Image unavailable</span>
          )}
          {original && original > sale && (
            <span className="absolute top-6 left-6 bg-neutral-900 text-white text-[10px] font-semibold tracking-wider uppercase px-2.5 py-1 rounded-md shadow-sm">
              Offer
            </span>
          )}
        </div>

        <div className="p-8 flex flex-col justify-between h-full">
          <div>
            <div className="flex justify-between items-start gap-4 mb-4">
              <h2 className="text-xl md:text-2xl font-medium tracking-tight text-neutral-900">
                {product.product_name}
              </h2>
              <button
                onClick={handleClose}
                className="p-1.5 rounded-full hover:bg-neutral-100 transition-colors text-neutral-400 hover:text-neutral-900"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <div className="flex items-baseline gap-3 mb-6">
              <span className="text-2xl font-semibold text-neutral-900">
                ${Number(sale).toFixed(2)}
              </span>
              {original && original > sale && (
                <span className="text-sm font-normal text-neutral-400 line-through">
                  ${Number(original).toFixed(2)}
                </span>
              )}
            </div>
            <div className="border-t border-neutral-100 my-4" />
            {product.description && (
              <p className="text-xs text-neutral-500 leading-relaxed font-normal whitespace-pre-line">
                {product.description}
              </p>
            )}
          </div>

          <div className="mt-8 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
                Quantity
              </span>
              <div className="inline-flex items-center border border-neutral-200 rounded-full p-1 bg-neutral-50/50">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium hover:bg-white active:scale-90 transition-all select-none text-neutral-600"
                >
                  —
                </button>
                <span className="w-10 text-center font-medium text-sm text-neutral-900 select-none">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => q + 1)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium hover:bg-white active:scale-90 transition-all select-none text-neutral-600"
                >
                  +
                </button>
              </div>
            </div>
            <button
              onClick={handleAddToCart}
              className="w-full py-4 rounded-2xl bg-neutral-900 text-white font-medium text-sm transition-all duration-300 hover:bg-neutral-800 shadow-md active:scale-[0.99]"
            >
              Add to Shopping Bag
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
