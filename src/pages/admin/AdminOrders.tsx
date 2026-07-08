import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Trash2, AlertTriangle, Package, MessageCircle, Eye, X } from "lucide-react";
import { supabase, type Order } from "@/lib/supabase";

/** Build a WhatsApp click-to-chat link with a pre-filled processed-order message. */
function whatsappOrderLink(order: Order): string | null {
  const raw = (order.customer_phone || "").replace(/\D/g, "");
  if (raw.length < 8) return null;
  // Ensure Lebanese country code prefix for 8-digit local numbers.
  const phone = raw.length === 8 ? `961${raw}` : raw;
  const name = order.customer_name || "Customer";
  const total = Number(order.total || 0).toFixed(2);
  const msg =
    `Dear ${name}, your order #${order.id} has been processed ✅\n` +
    `Status: Confirmed\n` +
    `Total: $${total}\n\n` +
    `Thank you for choosing our premium products 💛`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

const STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"] as const;
type Status = (typeof STATUSES)[number];

const STATUS_STYLES: Record<Status, string> = {
  pending: "bg-amber-100 text-amber-700 border-amber-200",
  confirmed: "bg-sky-100 text-sky-700 border-sky-200",
  shipped: "bg-violet-100 text-violet-700 border-violet-200",
  delivered: "bg-emerald-100 text-emerald-700 border-emerald-200",
  cancelled: "bg-gray-200 text-gray-600 border-gray-300",
};

/* ---------------------------------------------------------------------- */
/* Money + totals — single source of truth so the UI never shows a       */
/* number that wasn't actually derived from the order's line items.      */
/* ---------------------------------------------------------------------- */

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
function money(n: number) {
  return currency.format(Number.isFinite(n) ? n : 0);
}

type LineItem = { name?: string; price?: number; qty?: number; image?: string };

type Totals = {
  subtotal: number;
  discount: number;
  deliveryFee: number;
  computedTotal: number;
  storedTotal: number;
  storedSubtotal: number;
  mismatch: boolean;
  itemCount: number;
};

/** Recomputes every figure from the order's actual line items instead of
 * trusting whatever numbers were persisted, and flags any drift so admins
 * can spot a corrupted or tampered order at a glance. */
function calculateOrderTotals(order: Order): Totals {
  const items: LineItem[] = Array.isArray(order.items) ? (order.items as LineItem[]) : [];

  const itemCount = items.reduce((n, i) => n + (Number(i?.qty) || 0), 0);

  const subtotal = items.reduce((sum, i) => {
    const price = Number(i?.price);
    const qty = Number(i?.qty);
    if (!Number.isFinite(price) || !Number.isFinite(qty) || price < 0 || qty < 0) return sum;
    return sum + price * qty;
  }, 0);

  const rawDiscount = Number(order.discount);
  const discount = Number.isFinite(rawDiscount) ? Math.min(Math.max(rawDiscount, 0), subtotal) : 0;

  const rawDelivery = Number(order.delivery_fee);
  const deliveryFee = Number.isFinite(rawDelivery) ? Math.max(rawDelivery, 0) : 0;

  const computedTotal = Math.max(subtotal - discount + deliveryFee, 0);

  const storedTotal = Number(order.total) || 0;
  const storedSubtotal = Number(order.subtotal) || 0;

  // Half a cent tolerance for float rounding
  const mismatch = Math.abs(computedTotal - storedTotal) > 0.005;

  return {
    subtotal,
    discount,
    deliveryFee,
    computedTotal,
    storedTotal,
    storedSubtotal,
    mismatch,
    itemCount,
  };
}

/** Small reusable label used only on mobile, where the table collapses into
 * a stacked layout and each cell needs its column header inline. */
function CellLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="sm:hidden text-[11px] font-bold uppercase tracking-wider text-gray-400 shrink-0 w-20">
      {children}
    </span>
  );
}

/** Locks background scrolling while a modal is open, and restores the exact
 * scroll position on close. Without this, iOS/Android browsers can leave the
 * page scrollable behind a "fixed" modal, which is what makes the modal feel
 * like it's cut off or requires scrolling to reach. */
function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const scrollY = window.scrollY;
    const { style } = document.body;
    const prev = {
      position: style.position,
      top: style.top,
      left: style.left,
      right: style.right,
      width: style.width,
    };
    style.position = "fixed";
    style.top = `-${scrollY}px`;
    style.left = "0";
    style.right = "0";
    style.width = "100%";
    return () => {
      style.position = prev.position;
      style.top = prev.top;
      style.left = prev.left;
      style.right = prev.right;
      style.width = prev.width;
      window.scrollTo(0, scrollY);
    };
  }, [locked]);
}

export default function AdminOrders() {
  const qc = useQueryClient();
  const [open, setOpen] = useState<Order | null>(null);
  const [tab, setTab] = useState<Status>("pending");

  const {
    data: orders = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data || []) as Order[];
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of STATUSES) m[s] = 0;
    for (const o of orders) m[o.status] = (m[o.status] || 0) + 1;
    return m;
  }, [orders]);

  const filtered = useMemo(() => orders.filter((o) => o.status === tab), [orders, tab]);

  const mismatchCount = useMemo(
    () => orders.filter((o) => calculateOrderTotals(o).mismatch).length,
    [orders],
  );

  async function updateStatus(id: number, status: string) {
    const { error } = await supabase.from("orders").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Order updated");
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  }

  async function del(id: number) {
    if (!confirm(`Delete order #${id}? This cannot be undone.`)) return;
    const { error } = await supabase.from("orders").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Order deleted");
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-24 max-w-full overflow-x-hidden [-webkit-tap-highlight-color:transparent]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pt-4">
        <h1 className="font-display text-2xl font-bold text-gray-900">Orders</h1>
        {mismatchCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-full shadow-sm">
            <AlertTriangle className="w-4 h-4" />
            {mismatchCount} total{mismatchCount > 1 ? "s" : ""} recalculated
          </span>
        )}
      </div>

      {/* Status filter — horizontally scrollable on small screens */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none snap-x">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setTab(s)}
            className={`shrink-0 snap-start px-4 py-2 rounded-full text-sm font-medium capitalize border transition-colors duration-150 ${
              tab === s
                ? "bg-pink-600 text-white border-pink-600 shadow-md"
                : "bg-white border-gray-200 text-gray-600 hover:bg-pink-50 hover:border-pink-200 hover:text-pink-600"
            }`}
          >
            {s} <span className="ml-1 text-xs opacity-80">({counts[s] || 0})</span>
          </button>
        ))}
      </div>

      {isLoading && (
        <div className="bg-white border border-gray-100 rounded-3xl p-12 text-center text-gray-400 font-medium">
          Loading orders…
        </div>
      )}

      {isError && (
        <div className="bg-red-50 border border-red-100 rounded-3xl p-8 text-center text-red-600 shadow-sm">
          Couldn't load orders. Please refresh the page.
        </div>
      )}

      {!isLoading && !isError && filtered.length === 0 && (
        <div className="bg-white border border-gray-100 rounded-3xl p-16 text-center shadow-sm">
          <Package className="w-12 h-12 mx-auto text-gray-200 mb-4" />
          <p className="text-gray-500 font-medium">No {tab} orders right now.</p>
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* Desktop keeps the tabular view. Mobile gets a compact all-in-one */}
      {/* card that shows every detail and every action inline — no        */}
      {/* horizontal scroll, no hidden columns.                            */}
      {/* ---------------------------------------------------------------- */}
      {!isLoading && filtered.length > 0 && (
        <>
          {/* DESKTOP TABLE */}
          <div className="hidden sm:block bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50/80 text-left text-gray-500 text-xs uppercase tracking-wider">
                <tr>
                  <th className="p-4 font-semibold">#</th>
                  <th className="p-4 font-semibold">Date</th>
                  <th className="p-4 font-semibold">Customer</th>
                  <th className="p-4 font-semibold">Total</th>
                  <th className="p-4 font-semibold">Promo</th>
                  <th className="p-4 font-semibold">Status</th>
                  <th className="p-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => {
                  const t = calculateOrderTotals(o);
                  const wa = whatsappOrderLink(o);
                  return (
                    <tr key={o.id} className="border-t border-gray-50 hover:bg-gray-50/50">
                      <td className="p-4 font-medium">#{o.id}</td>
                      <td className="p-4 text-gray-600 whitespace-nowrap">
                        {new Date(o.created_at).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="p-4 min-w-0">
                        <div className="font-medium text-gray-900 truncate">{o.customer_name}</div>
                        <div className="text-xs text-gray-500 mt-0.5">{o.customer_phone}</div>
                      </td>
                      <td className="p-4">
                        <div className="font-bold text-gray-900">{money(t.computedTotal)}</div>
                        {t.mismatch && (
                          <div className="flex items-center gap-1 text-[11px] text-red-600 font-medium mt-1">
                            <AlertTriangle className="w-3 h-3" />
                            <span className="line-through opacity-70">{money(t.storedTotal)}</span>
                          </div>
                        )}
                      </td>
                      <td className="p-4">
                        {o.promo_code ? (
                          <span className="bg-pink-50 text-pink-700 px-2.5 py-1 rounded-md text-xs font-mono font-semibold border border-pink-100">
                            {o.promo_code}
                          </span>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="p-4">
                        <select
                          value={o.status}
                          onChange={(e) => updateStatus(o.id, e.target.value)}
                          className={`border rounded-xl px-3 py-1.5 text-xs font-bold capitalize outline-none focus:ring-2 focus:ring-pink-500 ${STATUS_STYLES[o.status as Status]}`}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <div className="flex justify-end gap-2">
                          {wa && (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#25D366]/10 text-[#1da851] hover:bg-[#25D366] hover:text-white text-xs font-bold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> Chat
                            </a>
                          )}
                          <button
                            onClick={() => setOpen(o)}
                            className="flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-bold"
                          >
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>
                          <button
                            onClick={() => del(o.id)}
                            className="flex items-center gap-1 px-3 py-2 rounded-xl border border-red-100 text-red-600 hover:bg-red-50 text-xs font-bold"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MOBILE — dense all-in-one cards, everything visible, no side scroll */}
          <div className="sm:hidden space-y-3">
            {filtered.map((o) => {
              const t = calculateOrderTotals(o);
              const wa = whatsappOrderLink(o);
              return (
                <div
                  key={o.id}
                  className="bg-white border border-gray-100 rounded-2xl shadow-sm p-3.5"
                >
                  {/* Top row: order id + date + total */}
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-gray-900 text-sm">#{o.id}</span>
                        <span className="text-[11px] text-gray-500">
                          {new Date(o.created_at).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                        {o.promo_code && (
                          <span className="bg-pink-50 text-pink-700 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border border-pink-100">
                            {o.promo_code}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 min-w-0">
                        <div className="font-semibold text-gray-900 text-[13px] truncate">
                          {o.customer_name}
                        </div>
                        <div className="text-[11px] text-gray-500 truncate">{o.customer_phone}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-gray-900 text-sm whitespace-nowrap">
                        {money(t.computedTotal)}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        {t.itemCount} item{t.itemCount === 1 ? "" : "s"}
                      </div>
                      {t.mismatch && (
                        <div className="inline-flex items-center gap-0.5 text-[10px] text-red-600 font-medium mt-0.5">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          <span className="line-through opacity-70">{money(t.storedTotal)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status + actions grid — all inline, no horizontal scroll */}
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    <select
                      value={o.status}
                      onChange={(e) => updateStatus(o.id, e.target.value)}
                      className={`col-span-2 border rounded-lg px-2 py-2 text-xs font-bold capitalize outline-none ${STATUS_STYLES[o.status as Status]}`}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={`mt-1.5 grid ${wa ? "grid-cols-3" : "grid-cols-2"} gap-1.5`}>
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-1 py-2 rounded-lg bg-[#25D366]/10 text-[#1da851] active:bg-[#25D366] active:text-white text-[11px] font-bold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Chat
                      </a>
                    )}
                    <button
                      onClick={() => setOpen(o)}
                      className="flex items-center justify-center gap-1 py-2 rounded-lg bg-pink-600 text-white text-[11px] font-bold active:bg-pink-700"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                    <button
                      onClick={() => del(o.id)}
                      className="flex items-center justify-center gap-1 py-2 rounded-lg bg-red-50 text-red-600 text-[11px] font-bold active:bg-red-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ---------------- Order detail sheet ---------------- */}
      {open && <OrderDetail order={open} onClose={() => setOpen(null)} onDelete={del} />}
    </div>
  );
}

function OrderDetail({
  order,
  onClose,
  onDelete,
}: {
  order: Order;
  onClose: () => void;
  onDelete: (id: number) => void;
}) {
  const t = calculateOrderTotals(order);
  const items: LineItem[] = Array.isArray(order.items) ? (order.items as LineItem[]) : [];
  const sheetRef = useRef<HTMLDivElement>(null);

  // Lock the page behind the modal so nothing can scroll out from under it.
  useBodyScrollLock(true);

  // Guarantee the sheet always opens scrolled to its top, and that Escape closes it.
  useEffect(() => {
    sheetRef.current?.scrollTo(0, 0);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Portal straight to <body>. This guarantees the overlay is always
  // positioned relative to the real viewport — never clipped, offset, or
  // requiring a scroll — no matter what layout this component is mounted
  // inside elsewhere in the app.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 [-webkit-tap-highlight-color:transparent]"
      style={{ height: "100dvh" }}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg flex flex-col shadow-2xl overflow-y-auto overscroll-contain"
        style={{ maxHeight: "92dvh" }}
      >
        {/* Modal Header Sticky */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 shrink-0 sticky top-0 bg-white z-10">
          <div>
            <h2 className="font-display font-bold text-xl text-gray-900">Order #{order.id}</h2>
            <span
              className={`inline-block mt-1.5 border rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_STYLES[order.status as Status]}`}
            >
              {order.status}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-2 bg-gray-50 active:bg-gray-200 sm:hover:bg-gray-100 rounded-full text-gray-500"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 pb-8 sm:pb-5 space-y-6">
          <div className="bg-gray-50 p-4 rounded-2xl text-sm space-y-2 border border-gray-100">
            <div className="grid grid-cols-[80px_1fr] gap-2">
              <span className="text-gray-500 font-medium">Customer</span>
              <span className="font-semibold text-gray-900">{order.customer_name}</span>
            </div>
            <div className="grid grid-cols-[80px_1fr] gap-2">
              <span className="text-gray-500 font-medium">Phone</span>
              <span className="text-gray-900">{order.customer_phone}</span>
            </div>
            <div className="grid grid-cols-[80px_1fr] gap-2">
              <span className="text-gray-500 font-medium">Email</span>
              <span className="text-gray-900">{order.customer_email || "—"}</span>
            </div>
            <div className="grid grid-cols-[80px_1fr] gap-2">
              <span className="text-gray-500 font-medium">Address</span>
              <span className="text-gray-900">
                {order.address}, {order.city}
              </span>
            </div>
            {order.notes && (
              <div className="grid grid-cols-[80px_1fr] gap-2 pt-2 border-t border-gray-200 mt-2">
                <span className="text-gray-500 font-medium">Notes</span>
                <span className="text-gray-900 italic">{order.notes}</span>
              </div>
            )}
          </div>

          <div>
            <h3 className="font-bold text-gray-900 mb-3 flex justify-between items-end">
              <span>Items</span>
              <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-1 rounded-md">
                {t.itemCount} Total
              </span>
            </h3>
            <ul className="space-y-3">
              {items.map((i, idx) => {
                const price = Number(i.price) || 0;
                const qty = Number(i.qty) || 0;
                return (
                  <li
                    key={idx}
                    className="flex items-center gap-3 bg-white border border-gray-100 p-2 rounded-xl shadow-sm"
                  >
                    {i.image ? (
                      <img
                        src={i.image}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-lg object-cover bg-gray-50 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-gray-50 flex items-center justify-center shrink-0">
                        <Package className="w-5 h-5 text-gray-300" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm text-gray-900 truncate">
                        {i.name || "Item"}
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {money(price)} × {qty}
                      </div>
                    </div>
                    <div className="shrink-0 font-bold text-sm pr-2 text-gray-900">
                      {money(price * qty)}
                    </div>
                  </li>
                );
              })}
              {items.length === 0 && (
                <li className="text-gray-400 text-sm text-center py-4">No items on this order.</li>
              )}
            </ul>
          </div>

          <div className="bg-white border border-gray-100 rounded-2xl p-4 text-sm space-y-2 shadow-sm">
            <div className="flex justify-between text-gray-500 font-medium">
              <span>Subtotal</span>
              <span className="text-gray-900">{money(t.subtotal)}</span>
            </div>
            {t.discount > 0 && (
              <div className="flex justify-between text-pink-600 font-medium">
                <span>Discount {order.promo_code ? `(${order.promo_code})` : ""}</span>
                <span>-{money(t.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-gray-500 font-medium">
              <span>Delivery</span>
              <span className="text-gray-900">{money(t.deliveryFee)}</span>
            </div>
            <div className="flex justify-between font-bold text-lg pt-3 border-t border-gray-100 mt-2 text-gray-900">
              <span>Total</span>
              <span>{money(t.computedTotal)}</span>
            </div>

            {t.mismatch && (
              <div className="flex items-start gap-2 bg-red-50 border border-red-100 text-red-700 text-xs rounded-xl p-3 mt-4">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span className="leading-relaxed">
                  Total recalculated from items. Database stored <b>{money(t.storedTotal)}</b>.
                  Please double-check before fulfilling.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="p-4 border-t border-gray-100 bg-gray-50 rounded-b-3xl shrink-0 flex flex-col sm:flex-row gap-3 sticky bottom-0">
          {whatsappOrderLink(order) && (
            <a
              href={whatsappOrderLink(order)!}
              target="_blank"
              rel="noreferrer"
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#25D366] text-white text-sm font-bold shadow-sm active:brightness-90"
            >
              <MessageCircle className="w-5 h-5" /> Notify Customer
            </a>
          )}
          <button
            onClick={() => {
              onDelete(order.id);
              onClose();
            }}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white border border-red-200 text-red-600 active:bg-red-100 text-sm font-bold sm:flex-none"
          >
            <Trash2 className="w-4 h-4" /> Delete
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
