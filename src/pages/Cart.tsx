import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Trash2,
  Minus,
  Plus,
  ShoppingBag,
  Loader2,
  Gem,
  Wallet,
  Sparkles,
  Truck,
  Gift,
} from "lucide-react";
import { toast } from "sonner";
import { cart, useCart } from "@/lib/cart";
import { supabase } from "@/lib/supabase";
import DeliveryProgress from "@/components/DeliveryProgress";
import BannerStrip from "@/components/BannerStrip";

/**
 * LOYALTY ENGINE (shared rule with product page)
 * 1 point per $1 of subtotal, floored.
 * 150 points = $1.00 wallet cashback.
 */
const POINTS_PER_DOLLAR = 1;
const POINTS_PER_CASHBACK_DOLLAR = 150;

function calculateLoyalty(amount: number) {
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const pointsEarned = Math.floor(safeAmount * POINTS_PER_DOLLAR);
  const cashbackValue = pointsEarned / POINTS_PER_CASHBACK_DOLLAR;
  const pointsIntoCurrentTier = pointsEarned % POINTS_PER_CASHBACK_DOLLAR;
  const pointsToNextCashback =
    pointsIntoCurrentTier === 0 && pointsEarned > 0
      ? 0
      : POINTS_PER_CASHBACK_DOLLAR - pointsIntoCurrentTier;
  const progressPct = (pointsIntoCurrentTier / POINTS_PER_CASHBACK_DOLLAR) * 100;

  return { pointsEarned, cashbackValue, pointsToNextCashback, progressPct };
}

export default function Cart() {
  const { items, subtotal } = useCart();
  const freeDelivery = subtotal >= 100;
  const freeGift = subtotal >= 50;

  const loyalty = useMemo(() => calculateLoyalty(subtotal), [subtotal]);

  // Sync with real-time inventory
  useEffect(() => {
    async function validateStock() {
      if (!items?.length) return;
      const { data: stockData } = await supabase
        .from("all_products")
        .select("id, stock_qty")
        .in(
          "id",
          items.map((i) => i.id),
        );

      items.forEach((item) => {
        const prod = stockData?.find((p) => p.id === item.id);
        if (prod && prod.stock_qty !== null && item.qty > prod.stock_qty) {
          cart.update(item.id, prod.stock_qty);
          toast.warning(`Limited stock: Adjusted "${item.name}" quantity.`);
        }
      });
    }
    validateStock();
  }, [items]);

  const handleUpdate = async (id: number, newQty: number) => {
    if (newQty < 1) return;
    const { data: prod } = await supabase
      .from("all_products")
      .select("stock_qty")
      .eq("id", Number(id))
      .single();

    if (prod && newQty > (prod.stock_qty || 0)) {
      toast.error(`Only ${prod.stock_qty} units available.`);
      return;
    }
    cart.update(id, newQty);
  };

  if (!items)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#fff7f9] to-[#fdeef2]">
        <Loader2 className="animate-spin w-8 h-8 text-[#e78aab]" />
      </div>
    );

  if (items.length === 0)
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 bg-gradient-to-b from-[#fff7f9] to-[#fdeef2] animate-in fade-in duration-700">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/70 border border-[#f7dbe6] shadow-[0_6px_24px_rgba(230,140,170,0.15)] mb-8">
          <ShoppingBag className="w-9 h-9 text-[#f2a8c2]" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-light tracking-tight mb-3 text-[#4a3540] text-center">
          Your collection is empty
        </h1>
        <p className="text-[#a98a97] text-sm mb-8 text-center">
          Every item you add earns you points toward wallet cashback.
        </p>
        <Link
          to="/shop"
          className="px-10 py-4 rounded-full bg-gradient-to-r from-[#e78aab] to-[#c9738f] text-white hover:shadow-lg hover:shadow-[#f2a8c2]/40 hover:-translate-y-0.5 transition-all duration-300 uppercase tracking-[0.2em] text-xs font-semibold"
        >
          Discover Products
        </Link>
      </div>
    );

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fff7f9] to-[#fdeef2]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-24 animate-in fade-in duration-500">
        <BannerStrip placement="cart" />

        <div className="mb-10 sm:mb-20">
          <div className="mb-2 h-px w-12 bg-gradient-to-r from-[#f2a8c2] to-transparent" />
          <h1 className="text-2xl sm:text-5xl font-light tracking-tight text-[#4a3540] mb-5 sm:mb-8">
            Your Selection
          </h1>
          <DeliveryProgress />
        </div>

        <div className="grid lg:grid-cols-3 gap-10 sm:gap-16 lg:gap-20">
          {/* Cart Items */}
          <div className="lg:col-span-2 space-y-6 sm:space-y-10">
            {items.map((i) => {
              const itemTotal = i.price * i.qty;
              const itemPoints = Math.floor(itemTotal * POINTS_PER_DOLLAR);

              return (
                <div
                  key={i.id}
                  className="group rounded-2xl border border-[#f4e2ea] p-4 sm:p-0 sm:border-0 sm:border-b sm:rounded-none pb-6 sm:pb-10 transition-all duration-300 hover:border-[#f2a8c2]/40 bg-white/60 sm:bg-transparent"
                >
                  <div className="flex gap-4 sm:gap-8 items-start sm:items-center">
                    {/* Image */}
                    <div className="w-20 h-20 sm:w-32 sm:h-32 bg-[#fdf1f5] rounded-2xl overflow-hidden shrink-0 relative border border-[#f7dbe6]">
                      <img
                        src={i.image_url || i.image || "/placeholder.png"}
                        alt={i.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        onError={(e) => {
                          e.currentTarget.src = "/placeholder.png";
                        }}
                      />
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0 space-y-1.5 sm:space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-sm sm:text-xl font-medium sm:font-light text-[#4a3540] leading-snug break-words">
                          {i.name}
                        </h3>
                        <span className="text-sm sm:text-xl font-semibold sm:font-light text-[#4a3540] tabular-nums shrink-0 whitespace-nowrap">
                          ${itemTotal.toFixed(2)}
                        </span>
                      </div>

                      <p className="text-xs sm:text-base text-[#c9738f] font-medium">
                        ${i.price.toFixed(2)} each
                      </p>

                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#fdf1f5] border border-[#f7dbe6] px-2.5 py-1 text-[10px] sm:text-[11px] font-medium text-[#c98aa0]">
                        <Gem className="w-3 h-3 shrink-0" />+{itemPoints} pts
                      </div>
                    </div>
                  </div>

                  {/* Controls row — full width on mobile, wraps cleanly */}
                  <div className="flex items-center justify-between gap-3 mt-4 sm:mt-2 sm:pl-[9.5rem]">
                    <div className="flex items-center border border-[#f2c4d6] rounded-full px-0.5 bg-white/70 shrink-0">
                      <button
                        onClick={() => handleUpdate(i.id, i.qty - 1)}
                        className="p-2 sm:p-3 text-[#c9738f] hover:text-[#a8567a] transition-colors"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-3 sm:px-4 text-sm font-medium w-7 sm:w-10 text-center text-[#4a3540] tabular-nums">
                        {i.qty}
                      </span>
                      <button
                        onClick={() => handleUpdate(i.id, i.qty + 1)}
                        className="p-2 sm:p-3 text-[#c9738f] hover:text-[#a8567a] transition-colors"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      onClick={() => cart.remove(i.id)}
                      className="flex items-center gap-1.5 text-[#c9a3b0] hover:text-[#c9738f] transition-colors px-3 py-2 rounded-full hover:bg-[#fdf1f5] shrink-0"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="text-xs sm:hidden font-medium">Remove</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sidebar Summary */}
          <div className="lg:col-span-1">
            <div className="bg-white/80 backdrop-blur-sm p-5 sm:p-12 rounded-[1.5rem] sm:rounded-[2rem] sm:sticky sm:top-24 border border-[#f7dbe6] shadow-[0_6px_28px_rgba(230,140,170,0.14)] space-y-6 sm:space-y-10">
              <div>
                <h2 className="text-[10px] uppercase tracking-[0.3em] text-[#c98aa0] mb-5 sm:mb-10">
                  Order Summary
                </h2>

                <div className="space-y-4 sm:space-y-6 text-sm">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[#a98a97]">Subtotal</span>
                    <span className="font-medium text-[#4a3540] tabular-nums">
                      ${subtotal.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex items-start gap-2 text-[11px] leading-relaxed tracking-wide">
                    <Gift className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#c9738f]" />
                    <span className={freeGift ? "text-[#5f9e73] font-medium" : "text-[#a98a97]"}>
                      {freeGift
                        ? "Complimentary gift included"
                        : `Add $${(50 - subtotal).toFixed(2)} for a complimentary gift`}
                    </span>
                  </div>

                  <div className="flex items-start gap-2 text-[11px] leading-relaxed tracking-wide">
                    <Truck className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#c9738f]" />
                    <span
                      className={freeDelivery ? "text-[#5f9e73] font-medium" : "text-[#a98a97]"}
                    >
                      {freeDelivery
                        ? "Complimentary shipping applied"
                        : `Add $${(100 - subtotal).toFixed(2)} for complimentary shipping`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Loyalty / cashback card */}
              <div className="rounded-2xl border border-[#f7dbe6] bg-gradient-to-b from-[#fdf1f5] to-white p-4 sm:p-6">
                <div className="flex items-center gap-2 mb-4">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#f6b9d1] to-[#e78aab] shadow-sm shadow-[#f2a8c2]/40 shrink-0">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                  <h3 className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] sm:tracking-[0.16em] text-[#c98aa0] leading-tight">
                    Rewards on this cart
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <div className="min-w-0">
                    <div className="text-lg sm:text-2xl font-bold text-[#4a3540] tabular-nums">
                      {loyalty.pointsEarned.toLocaleString()}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-[#a98a97] mt-0.5 leading-tight">
                      points earned
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 sm:gap-1.5 text-lg sm:text-2xl font-bold text-[#4a3540] tabular-nums">
                      <Wallet className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#c9738f] shrink-0" />$
                      {loyalty.cashbackValue.toFixed(2)}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-[#a98a97] mt-0.5 leading-tight">
                      wallet cashback
                    </div>
                  </div>
                </div>

                <div className="mt-4 sm:mt-5">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-[#a98a97] mb-1.5 gap-2">
                    <span>Next $1 cashback</span>
                    <span className="tabular-nums whitespace-nowrap">
                      {loyalty.pointsToNextCashback === 0
                        ? "Unlocked!"
                        : `${loyalty.pointsToNextCashback} pts to go`}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#fbe6ee] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#f6b9d1] to-[#e78aab] transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(0, loyalty.progressPct))}%`,
                      }}
                    />
                  </div>
                </div>

                <p className="mt-4 text-[10px] leading-relaxed text-[#b7a2ac]">
                  Earn {POINTS_PER_DOLLAR} point per $1 spent. Every {POINTS_PER_CASHBACK_DOLLAR}{" "}
                  points redeems automatically for $1.00 in wallet cashback at checkout.
                </p>
              </div>

              <div className="border-t border-[#f4e2ea]" />

              <div className="flex justify-between items-center gap-3">
                <span className="text-[#4a3540]">Total</span>
                <span className="text-xl sm:text-3xl font-light text-[#4a3540] tabular-nums">
                  ${subtotal.toFixed(2)}
                </span>
              </div>

              <Link
                to="/checkout"
                className="w-full flex items-center justify-center gap-2 py-4 sm:py-6 rounded-full bg-gradient-to-r from-[#e78aab] to-[#c9738f] text-white hover:shadow-lg hover:shadow-[#f2a8c2]/40 hover:-translate-y-0.5 transition-all duration-300 uppercase tracking-[0.15em] sm:tracking-[0.2em] text-[11px] sm:text-xs font-semibold"
              >
                Secure Checkout
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
