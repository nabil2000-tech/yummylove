import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Package,
  Gem,
  Wallet,
  Truck,
  MapPin,
  Clock,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ShoppingBag,
  Receipt,
} from "lucide-react";

type OrderItem = {
  id?: string;
  name?: string;
  price?: number;
  qty?: number;
};

type Order = {
  id: string;
  status?: string;
  created_at: string;
  subtotal?: number;
  delivery_fee?: number;
  discount?: number;
  total?: number;
  points_earned?: number;
  points_redeemed?: number;
  items?: OrderItem[];
  city?: string;
  address?: string;
  customer_name?: string;
};

const STATUS_STYLES: Record<
  string,
  { bg: string; text: string; icon: JSX.Element; label: string }
> = {
  pending: {
    bg: "bg-[#fdf0dd]",
    text: "text-[#b5834a]",
    icon: <Clock className="w-3.5 h-3.5" />,
    label: "Pending",
  },
  confirmed: {
    bg: "bg-[#fdf1f5]",
    text: "text-[#c9738f]",
    icon: <Sparkles className="w-3.5 h-3.5" />,
    label: "Confirmed",
  },
  shipped: {
    bg: "bg-[#eef1fb]",
    text: "text-[#6a7fc9]",
    icon: <Truck className="w-3.5 h-3.5" />,
    label: "Shipped",
  },
  delivered: {
    bg: "bg-[#eaf5ec]",
    text: "text-[#5f9e73]",
    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    label: "Delivered",
  },
  cancelled: {
    bg: "bg-[#fbe4e4]",
    text: "text-[#b5566a]",
    icon: <XCircle className="w-3.5 h-3.5" />,
    label: "Cancelled",
  },
};

function getStatusStyle(status?: string) {
  const key = (status || "pending").toLowerCase();
  return STATUS_STYLES[key] || STATUS_STYLES.pending;
}

export default function Orders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [points, setPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      const [orderRes, profileRes] = await Promise.all([
        supabase
          .from("orders")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase.from("profiles").select("points").eq("id", user.id).maybeSingle(),
      ]);

      if (orderRes.data) setOrders(orderRes.data as unknown as Order[]);
      if (profileRes.data?.points !== undefined && profileRes.data?.points !== null) {
        setPoints(profileRes.data.points);
      }

      setLoading(false);
    }
    loadData();
  }, []);

  // Real, derived stats — computed from the actual orders array, not hardcoded.
  const totalOrders = orders.length;
  const lifetimeSpend = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const lifetimePointsEarned = orders.reduce((sum, o) => sum + (Number(o.points_earned) || 0), 0);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#fff7f9] to-[#fdeef2]">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#f7dbe6] border-t-[#e78aab]" />
          <p className="text-sm text-[#a98a97] tracking-wide">Loading your orders…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fff7f9] to-[#fdeef2]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        {/* Header */}
        <header className="mb-10 sm:mb-14">
          <div className="mb-3 h-px w-14 bg-gradient-to-r from-[#f2a8c2] to-transparent" />
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
            <div>
              <h1 className="text-3xl sm:text-5xl font-light tracking-tight text-[#4a3540]">
                Your Order History
              </h1>
              <p className="text-[#a98a97] mt-2 text-sm">
                Every purchase, every reward, all in one place.
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#e78aab] to-[#c9738f] text-white px-6 py-4 sm:px-8 sm:py-5 shadow-[0_8px_24px_rgba(230,140,170,0.35)]">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
                <Gem className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-white/80">
                  Reward Points
                </div>
                <div className="text-2xl font-bold tabular-nums">{points.toLocaleString()}</div>
              </div>
            </div>
          </div>

          {/* Lifetime stats strip */}
          {totalOrders > 0 && (
            <div className="mt-8 grid grid-cols-3 gap-3 sm:gap-4">
              <StatCard
                icon={<ShoppingBag className="w-4 h-4" />}
                label="Total Orders"
                value={totalOrders.toString()}
              />
              <StatCard
                icon={<Wallet className="w-4 h-4" />}
                label="Lifetime Spend"
                value={`$${lifetimeSpend.toFixed(2)}`}
              />
              <StatCard
                icon={<Sparkles className="w-4 h-4" />}
                label="Points Earned"
                value={lifetimePointsEarned.toLocaleString()}
              />
            </div>
          )}
        </header>

        {/* Orders list */}
        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/70 border border-[#f7dbe6] shadow-[0_6px_24px_rgba(230,140,170,0.15)] mb-6">
              <Package className="w-9 h-9 text-[#f2a8c2]" />
            </div>
            <h2 className="text-2xl font-light text-[#4a3540] mb-2">No orders found</h2>
            <p className="text-[#a98a97] text-sm">
              Start shopping to begin earning rewards on every purchase.
            </p>
          </div>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            {orders.map((order) => {
              const style = getStatusStyle(order.status);
              const isExpanded = expandedId === order.id;
              const items = order.items || [];
              const subtotal = Number(order.subtotal) || 0;
              const deliveryFee = Number(order.delivery_fee) || 0;
              const discount = Number(order.discount) || 0;
              const total = Number(order.total) || subtotal + deliveryFee - discount;
              const earned = Number(order.points_earned) || 0;
              const redeemed = Number(order.points_redeemed) || 0;

              return (
                <div
                  key={order.id}
                  className="bg-white/85 backdrop-blur-sm rounded-[1.75rem] border border-[#f7dbe6] shadow-[0_6px_28px_rgba(230,140,170,0.10)] overflow-hidden transition-all duration-300 hover:shadow-[0_10px_36px_rgba(230,140,170,0.18)]"
                >
                  {/* Card header — always visible */}
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : order.id)}
                    className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 sm:p-8 text-left"
                  >
                    <div className="flex items-start sm:items-center gap-4">
                      <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#fdf1f5] to-[#f7dbe6] border border-[#f2c4d6]">
                        <Receipt className="w-5 h-5 text-[#c9738f]" />
                      </div>
                      <div>
                        <p className="text-[10px] text-[#c9a3b0] font-mono uppercase tracking-[0.15em]">
                          Order #
                          {String(order.id || "N/A")
                            .slice(0, 8)
                            .toUpperCase()}
                        </p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${style.bg} ${style.text}`}
                          >
                            {style.icon}
                            {style.label}
                          </span>
                          <span className="text-xs text-[#a98a97]">
                            {new Date(order.created_at).toLocaleDateString(undefined, {
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 sm:gap-8 pl-16 sm:pl-0">
                      <div className="text-right">
                        <div className="text-2xl font-light text-[#4a3540] tabular-nums">
                          ${total.toFixed(2)}
                        </div>
                        {earned > 0 && (
                          <div className="flex items-center justify-end gap-1 text-[11px] text-[#5f9e73] font-medium mt-0.5">
                            <Gem className="w-3 h-3" /> +{earned} pts
                          </div>
                        )}
                      </div>
                      <div className="text-[#c9a3b0]">
                        {isExpanded ? (
                          <ChevronUp className="w-5 h-5" />
                        ) : (
                          <ChevronDown className="w-5 h-5" />
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Expandable detail */}
                  {isExpanded && (
                    <div className="px-6 sm:px-8 pb-8 pt-2 border-t border-[#f4e2ea] animate-in fade-in duration-300">
                      <div className="grid md:grid-cols-5 gap-8 mt-6">
                        {/* Items */}
                        <div className="md:col-span-3 space-y-3">
                          <h3 className="text-[10px] uppercase tracking-[0.2em] text-[#c98aa0] font-semibold mb-3">
                            Items ({items.length})
                          </h3>
                          {items.length === 0 ? (
                            <p className="text-sm text-[#a98a97] italic">
                              No item details available.
                            </p>
                          ) : (
                            items.map((item, idx) => {
                              const price = Number(item.price) || 0;
                              const qty = Number(item.qty) || 0;
                              return (
                                <div
                                  key={item.id || idx}
                                  className="flex items-center justify-between rounded-xl bg-[#fdf7f9] border border-[#f7dbe6] px-4 py-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium text-[#4a3540] truncate">
                                      {item.name || "Unnamed item"}
                                    </p>
                                    <p className="text-xs text-[#a98a97]">
                                      ${price.toFixed(2)} × {qty}
                                    </p>
                                  </div>
                                  <span className="text-sm font-semibold text-[#4a3540] tabular-nums shrink-0 ml-4">
                                    ${(price * qty).toFixed(2)}
                                  </span>
                                </div>
                              );
                            })
                          )}

                          {(order.city || order.address) && (
                            <div className="flex items-start gap-2 mt-4 text-xs text-[#a98a97]">
                              <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#c9738f]" />
                              <span>{[order.address, order.city].filter(Boolean).join(", ")}</span>
                            </div>
                          )}
                        </div>

                        {/* Payment / points breakdown */}
                        <div className="md:col-span-2">
                          <h3 className="text-[10px] uppercase tracking-[0.2em] text-[#c98aa0] font-semibold mb-3">
                            Payment Summary
                          </h3>
                          <div className="rounded-2xl border border-[#f7dbe6] bg-gradient-to-b from-[#fdf1f5] to-white p-5 space-y-2.5 text-sm">
                            <Row label="Subtotal" value={`$${subtotal.toFixed(2)}`} />
                            <Row label="Delivery" value={`$${deliveryFee.toFixed(2)}`} />
                            {redeemed > 0 && (
                              <Row
                                label={`Points redeemed (−${redeemed})`}
                                value={`−$${discount.toFixed(2)}`}
                                accent
                              />
                            )}
                            <div className="pt-3 border-t border-[#f4e2ea] flex justify-between text-lg font-semibold text-[#4a3540]">
                              <span>Total</span>
                              <span className="tabular-nums">${total.toFixed(2)}</span>
                            </div>

                            {earned > 0 && (
                              <div className="flex items-center gap-2 pt-3 mt-1 border-t border-[#f4e2ea] text-xs text-[#5f9e73] font-medium">
                                <Wallet className="w-3.5 h-3.5" />
                                Earned {earned} pts from this order
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: JSX.Element; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/70 backdrop-blur-sm border border-[#f7dbe6] px-4 py-4 sm:px-5 sm:py-5 shadow-[0_4px_18px_rgba(230,140,170,0.08)]">
      <div className="flex items-center gap-1.5 text-[#c9738f] mb-2">
        {icon}
        <span className="text-[10px] uppercase tracking-[0.14em] text-[#a98a97]">{label}</span>
      </div>
      <div className="text-lg sm:text-xl font-semibold text-[#4a3540] tabular-nums truncate">
        {value}
      </div>
    </div>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={`flex justify-between ${accent ? "text-[#5f9e73] font-medium" : "text-[#7d6a72]"}`}
    >
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
