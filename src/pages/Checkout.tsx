import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { cart, useCart } from "@/lib/cart";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import {
  pointsFromSubtotal,
  pointsToUSD,
  clampRedeem,
  MIN_REDEEM_POINTS,
  POINTS_PER_DOLLAR_REDEEM,
} from "@/lib/points";
import {
  Loader2,
  ShieldCheck,
  MapPin,
  User,
  Phone,
  Lock,
  Mail,
  Sparkles,
  Home,
  Truck,
  Gem,
  Wallet,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Crown,
  ArrowRight,
  RefreshCw,
  Gift,
} from "lucide-react";

const LEBANESE_PREFIXES = ["03", "70", "71", "76", "78", "79", "81"];
const BASE_DELIVERY_FEE = 4.0;
const FREE_DELIVERY_THRESHOLD = 100;
const FREE_GIFT_THRESHOLD = 50;

export default function Checkout() {
  const { items, subtotal: reportedSubtotal } = useCart();
  const { user, loading: authLoading } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(true);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: user?.email || "",
    city: "",
    address: "",
    notes: "",
  });
  const [redeem, setRedeem] = useState(0);

  // Idempotency
  const idempotencyKey = useRef<string>(crypto.randomUUID());
  const submittedRef = useRef(false);

  // Prefill delivery details
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, email, phone, city, address")
        .eq("id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const metaName =
        (user.user_metadata as any)?.full_name || (user.user_metadata as any)?.name || "";
      const rawPhone = String(data?.phone || "")
        .replace(/\D/g, "")
        .replace(/^961/, "")
        .slice(-8);
      setForm((f) => ({
        name: f.name || data?.full_name || metaName || "",
        email: f.email || data?.email || user.email || "",
        phone: f.phone || rawPhone || "",
        city: f.city || data?.city || "",
        address: f.address || data?.address || "",
        notes: f.notes,
      }));
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Wallet Balance
  const [points, setPoints] = useState(0);
  const [pointsLoading, setPointsLoading] = useState(true);
  const [pointsRefreshing, setPointsRefreshing] = useState(false);

  async function fetchPoints(uid: string): Promise<number> {
    const { data, error } = await supabase
      .from("profiles")
      .select("points")
      .eq("id", uid)
      .maybeSingle();
    if (error) {
      console.error("Wallet balance fetch failed:", error);
      toast.error("Couldn't load your wallet balance");
      return 0;
    }
    return Number(data?.points) || 0;
  }

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setPointsLoading(false);
      return;
    }
    setPointsLoading(true);
    fetchPoints(user.id).then((p) => {
      if (!active) return;
      setPoints(p);
      setPointsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  async function handleRefreshPoints() {
    if (!user?.id || pointsRefreshing) return;
    setPointsRefreshing(true);
    const p = await fetchPoints(user.id);
    setPoints(p);
    setPointsRefreshing(false);
    toast.success("Wallet balance refreshed");
  }

  // Cart Verification
  const verifiedItems = useMemo(() => {
    return (items || []).map((i: any) => {
      const safePrice = Number.isFinite(i.price) ? i.price : 0;
      const safeQty = Number.isFinite(i.qty) && i.qty > 0 ? i.qty : 0;
      const lineTotal = Number((safePrice * safeQty).toFixed(2));
      const image = i.image || i.image_url || i.img || i.thumbnail || null;
      return { ...i, safePrice, safeQty, lineTotal, image };
    });
  }, [items]);

  const computedSubtotal = useMemo(
    () => Number(verifiedItems.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2)),
    [verifiedItems],
  );

  const subtotal = computedSubtotal;
  const qualifiesFreeDelivery = subtotal >= FREE_DELIVERY_THRESHOLD;
  const qualifiesFreeGift = subtotal >= FREE_GIFT_THRESHOLD;
  const deliveryFee = qualifiesFreeDelivery ? 0 : BASE_DELIVERY_FEE;
  const baseTotal = Number((subtotal + deliveryFee).toFixed(2));

  const validRedeem = useMemo(
    () => clampRedeem(redeem, points, Math.max(0, baseTotal - 0.01)),
    [redeem, points, baseTotal],
  );
  const discount = pointsToUSD(validRedeem);
  const total = Number(Math.max(0, baseTotal - discount).toFixed(2));

  const willEarn = useMemo(() => pointsFromSubtotal(subtotal), [subtotal]);

  const pointsIntoTier =
    points % MIN_REDEEM_POINTS === 0 && points > 0 ? MIN_REDEEM_POINTS : points % MIN_REDEEM_POINTS;
  const redeemProgressPct = Math.min(100, (pointsIntoTier / MIN_REDEEM_POINTS) * 100);

  const balanceAfterOrder = Math.max(0, points - validRedeem + willEarn);
  const maxRedeemSteps =
    Math.floor(Math.min(points, baseTotal * POINTS_PER_DOLLAR_REDEEM) / MIN_REDEEM_POINTS) *
    MIN_REDEEM_POINTS;
  const canRedeem = points >= MIN_REDEEM_POINTS && maxRedeemSteps > 0;

  function setRedeemValue(v: number) {
    const clamped = clampRedeem(v, points, Math.max(0, baseTotal - 0.01));
    setRedeem(clamped);
  }

  // Progress Meter
  const checks = [
    form.name.trim().length > 1,
    /^\S+@\S+\.\S+$/.test(form.email),
    LEBANESE_PREFIXES.some((p) => form.phone.startsWith(p)) && form.phone.length === 8,
    form.city.trim().length > 1,
    form.address.trim().length > 3,
  ];
  const completionPct = (checks.filter(Boolean).length / checks.length) * 100;
  const formComplete = checks.every(Boolean);

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (loading || submittedRef.current) return;

    if (verifiedItems.length === 0) return toast.error("Your cart is empty.");

    const cleaned = form.phone.replace(/\D/g, "");
    if (cleaned.length !== 8 || !LEBANESE_PREFIXES.some((p) => cleaned.startsWith(p))) {
      return toast.error("Enter a valid Lebanese number (03/70/71/76/78/79/81 + 6 digits).");
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return toast.error("Enter a valid email address.");
    if (!form.name.trim() || !form.city.trim() || !form.address.trim())
      return toast.error("Please complete all delivery fields.");

    setLoading(true);
    submittedRef.current = true;
    try {
      const livePoints = user ? await fetchPoints(user.id) : 0;
      const finalItems = verifiedItems;
      const finalSubtotal = Number(finalItems.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2));
      const finalDeliveryFee = finalSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : BASE_DELIVERY_FEE;
      const finalBaseTotal = Number((finalSubtotal + finalDeliveryFee).toFixed(2));
      const finalRedeem = user
        ? clampRedeem(redeem, livePoints, Math.max(0, finalBaseTotal - 0.01))
        : 0;
      const finalDiscount = pointsToUSD(finalRedeem);
      const finalTotal = Number(Math.max(0, finalBaseTotal - finalDiscount).toFixed(2));
      const finalEarn = user ? pointsFromSubtotal(finalSubtotal) : 0;

      if (user && finalRedeem !== validRedeem) {
        toast.info("Your wallet balance changed — redemption amount adjusted.");
      }

      const key = idempotencyKey.current;

      if (user) {
        const { data: existing } = await supabase
          .from("orders")
          .select("id")
          .eq("user_id", user.id)
          .eq("notes", `#idem:${key}`)
          .limit(1)
          .maybeSingle();

        if (existing?.id) {
          cart.clear();
          toast.success("Order already placed", {
            description: "We caught a duplicate submit and reused your existing order.",
          });
          nav("/orders");
          return;
        }
      }

      const humanNotes = form.notes.trim();
      const stampedNotes = humanNotes ? `${humanNotes}\n---\n#idem:${key}` : `#idem:${key}`;

      const { data: order, error: dbError } = await supabase
        .from("orders")
        .insert({
          user_id: user?.id ?? null,
          customer_name: form.name.trim(),
          customer_email: form.email.trim().toLowerCase(),
          customer_phone: `+961${cleaned}`,
          city: form.city.trim(),
          address: form.address.trim(),
          notes: stampedNotes,
          subtotal: finalSubtotal,
          delivery_fee: finalDeliveryFee,
          discount: finalDiscount,
          total: finalTotal,
          items: finalItems,
          status: "pending",
          points_earned: finalEarn,
          points_redeemed: finalRedeem,
          points_discount: finalDiscount,
        })
        .select("id")
        .single();

      if (dbError) throw dbError;

      if (user) {
        await supabase.from("profiles").upsert(
          {
            id: user.id,
            email: form.email.trim().toLowerCase(),
            phone: `+961${cleaned}`,
            city: form.city.trim(),
            address: form.address.trim(),
            full_name: form.name.trim(),
          },
          { onConflict: "id" },
        );

        if (finalRedeem > 0) {
          const { error: redeemErr } = await supabase.rpc("adjust_points", {
            _user_id: user.id,
            _delta: -finalRedeem,
            _order_id: order.id,
            _reason: "redeem",
          });
          if (redeemErr) throw redeemErr;
        }
        if (finalEarn > 0) {
          const { error: earnErr } = await supabase.rpc("adjust_points", {
            _user_id: user.id,
            _delta: finalEarn,
            _order_id: order.id,
            _reason: "earn",
          });
          if (earnErr) throw earnErr;
        }

        const settledPoints = await fetchPoints(user.id);
        setPoints(settledPoints);
        window.dispatchEvent(new Event("points:change"));
      }

      cart.clear();
      toast.success("Order confirmed", {
        description: `Thank you! ${finalEarn > 0 ? `You earned ${finalEarn} pts ♥️` : ""}`,
      });
      nav(user ? "/orders" : "/", { state: user ? undefined : { orderConfirmed: true } });
    } catch (err: any) {
      console.error(err);
      submittedRef.current = false;
      toast.error("Checkout failed", { description: err?.message || "Please try again." });
    } finally {
      setLoading(false);
    }
  }

  // ── SESSION CHECK (guest checkout allowed) ─────────────────────
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050505]">
        <div className="flex flex-col items-center gap-5">
          <div className="relative h-12 w-12">
            <div className="absolute inset-0 rounded-full border border-[#f4b8c8]/20" />
            <div className="absolute inset-0 rounded-full border-t-2 border-[#f4b8c8] animate-spin" />
            <Crown className="absolute inset-0 m-auto w-4 h-4 text-[#f4b8c8]" />
          </div>
          <p className="text-[11px] tracking-[0.3em] uppercase text-[#f4b8c8]/80">
            Preparing Checkout
          </p>
        </div>
      </div>
    );
  }
  // ─────────────────────────────────────────────────────────────

  return (
    <div className="lux relative min-h-screen bg-[#050505] text-white overflow-x-hidden">
      {/* Ambient drifting pink orbs */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 overflow-hidden opacity-40 -z-0"
      >
        <div className="orb orb-a" />
        <div className="orb orb-b" />
      </div>

      {/* Delivery notice */}
      <div className="relative z-10 bg-[#0a0a0a] text-[#f4b8c8] text-center text-[10px] sm:text-[11px] font-medium tracking-[0.2em] uppercase py-3 px-4 border-b border-[#f4b8c8]/10">
        <span className="inline-flex items-center justify-center gap-2 flex-wrap">
          <Truck className="w-3.5 h-3.5 shrink-0" />
          <span>Complimentary courier delivery — Lebanon only</span>
        </span>
      </div>

      {/* Sticky top bar with step, live progress, Checkout Now (top) */}
      <div className="sticky top-0 z-30 bg-[#050505]/80 backdrop-blur-xl border-b border-white/5 shadow-2xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-full bg-[#111] border border-white/10 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(244,184,200,0.1)]">
              <Crown className="w-3.5 h-3.5 text-[#f4b8c8]" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] uppercase tracking-[0.25em] text-[#a0a0a0]">
                Step 2 of 2
              </div>
              <div className="text-xs sm:text-sm font-medium text-white truncate">
                Delivery &amp; Payment
              </div>
            </div>
          </div>
          <button
            type="submit"
            form="checkout-form"
            disabled={loading || verifiedItems.length === 0}
            className="cta-premium shrink-0 !py-2.5 !px-4 sm:!px-6 text-[11px] sm:text-xs"
          >
            {loading ? (
              <Loader2 className="animate-spin w-4 h-4" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Checkout Now</span>
            <span className="tabular-nums font-semibold">
              <AnimatedNumber value={total} prefix="$" />
            </span>
          </button>
        </div>
        <div className="h-[1px] w-full bg-white/5">
          <div
            className="h-full bg-gradient-to-r from-[#f4b8c8] to-[#ffdae3] transition-[width] duration-500 ease-out shadow-[0_0_10px_#f4b8c8]"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>

      <form
        id="checkout-form"
        onSubmit={handleCheckout}
        className="relative z-10 max-w-6xl mx-auto px-4 py-10 sm:py-16 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16"
      >
        <div className="lg:col-span-7 order-2 lg:order-1">
          <header className="mb-8 sm:mb-14 fade-up" style={{ animationDelay: "0ms" }}>
            <div className="grow-line mb-4 h-px bg-gradient-to-r from-[#f4b8c8] to-transparent" />
            <div className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#a0a0a0] mb-3">
              Secure Checkout
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-medium tracking-tight text-white">
              Delivery Details
            </h1>
            <p className="text-[#888] mt-3 text-xs sm:text-sm">
              Every order is hand-packed and insured until it reaches your door.
            </p>
          </header>

          <div className="space-y-6 sm:space-y-9">
            <Field icon={<User className="w-5 h-5" />} delay="60ms">
              <input
                required
                value={form.name}
                placeholder="Full Name"
                className="fld"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                autoComplete="name"
              />
            </Field>

            <Field icon={<Mail className="w-5 h-5" />} delay="110ms">
              <input
                type="email"
                required
                value={form.email}
                placeholder="Email Address"
                className="fld"
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                autoComplete="email"
              />
            </Field>

            <div
              className="flex items-center border-b border-white/10 pb-3 group focus-within:border-[#f4b8c8] transition-colors fade-up"
              style={{ animationDelay: "160ms" }}
            >
              <Phone className="text-[#555] w-5 h-5 mr-2 sm:mr-3 shrink-0 group-focus-within:text-[#f4b8c8] transition-colors" />
              <span className="text-[#a0a0a0] font-mono text-sm select-none shrink-0">+961</span>
              <input
                required
                inputMode="numeric"
                pattern="[0-9]*"
                value={form.phone}
                placeholder="70 000 000"
                maxLength={8}
                className="w-full min-w-0 ml-2 sm:ml-3 bg-transparent outline-none text-base text-white placeholder:text-white/20"
                onChange={(e) =>
                  setForm({ ...form, phone: e.target.value.replace(/\D/g, "").slice(0, 8) })
                }
                autoComplete="tel-national"
              />
            </div>

            <Field icon={<Home className="w-5 h-5" />} delay="210ms">
              <input
                required
                value={form.city}
                placeholder="City (e.g. Beirut, Tripoli)"
                className="fld"
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                autoComplete="address-level2"
              />
            </Field>

            <Field icon={<MapPin className="w-5 h-5" />} delay="260ms">
              <input
                required
                value={form.address}
                placeholder="Street, Building, Floor"
                className="fld"
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                autoComplete="street-address"
              />
            </Field>

            <div className="relative group fade-up" style={{ animationDelay: "310ms" }}>
              <div className="absolute left-0 top-3 text-[#555] group-focus-within:text-[#f4b8c8] transition-colors">
                <MessageSquare className="w-5 h-5" />
              </div>
              <textarea
                value={form.notes}
                placeholder="Delivery instructions (optional)"
                className="w-full pl-10 pb-3 bg-transparent border-b border-white/10 outline-none focus:border-[#f4b8c8] transition-all h-20 resize-none placeholder:text-white/20 text-white"
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            {formComplete && (
              <div className="flex items-center gap-2 text-xs text-[#f4b8c8] font-medium pt-1 fade-up">
                <CheckCircle2 className="w-4 h-4 shrink-0 pop-in" />
                Delivery details look good
              </div>
            )}
          </div>
        </div>

        {/* 
          Fixed Error: <aside> is now properly closed with </aside> instead of </div> 
        */}
        <aside className="lg:col-span-5 order-1 lg:order-2">
          <div className="card-rise bg-[#0d0d0d]/80 backdrop-blur-2xl p-5 sm:p-8 lg:p-10 rounded-[1.75rem] sm:rounded-[2rem] shadow-[0_18px_60px_rgba(0,0,0,0.4)] border border-white/5 lg:sticky lg:top-28 space-y-5 sm:space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.25em] text-[#a0a0a0]">
                Order Summary
              </h2>
              <button
                type="button"
                onClick={() => setShowBreakdown((s) => !s)}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-[#f4b8c8] hover:text-white transition-colors shrink-0"
              >
                {showBreakdown ? "Hide items" : "Show items"}
                {showBreakdown ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            </div>

            {showBreakdown && (
              <div className="space-y-4 max-h-56 overflow-auto pr-2 -mt-1 scrollbar-thin scrollbar-thumb-white/10">
                {verifiedItems.map((i, idx) => {
                  const itemPoints = Math.floor(i.lineTotal * 1);
                  return (
                    <div
                      key={i.id}
                      className="flex items-center gap-3 text-xs fade-up"
                      style={{ animationDelay: `${idx * 60}ms` }}
                    >
                      {i.image ? (
                        <img
                          src={i.image}
                          alt={i.name}
                          className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#1a1a1a] to-[#111] border border-white/5 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-white font-medium truncate">
                          {i.name} <span className="text-[#666] font-normal">× {i.safeQty}</span>
                        </div>
                        <div className="text-[10px] text-[#f4b8c8] flex items-center gap-1 mt-0.5">
                          <Gem className="w-2.5 h-2.5 shrink-0" /> +{itemPoints} pts
                        </div>
                      </div>
                      <span className="tabular-nums text-white font-medium shrink-0">
                        ${i.lineTotal.toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-3 text-sm">
              <Row label="Subtotal" value={`$${subtotal.toFixed(2)}`} />
              <Row
                label="Delivery"
                value={qualifiesFreeDelivery ? "FREE" : `$${BASE_DELIVERY_FEE.toFixed(2)}`}
                accent={qualifiesFreeDelivery}
              />
              {validRedeem > 0 && (
                <Row
                  label={`Wallet redeemed (−${validRedeem} pts)`}
                  value={`−$${discount.toFixed(2)}`}
                  accent
                />
              )}

              {/* Free delivery / free gift progress */}
              <div className="pt-2 space-y-2">
                <div className="flex items-start gap-2 text-[11px] leading-relaxed">
                  <Truck className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#f4b8c8]" />
                  <span
                    className={qualifiesFreeDelivery ? "text-[#f4b8c8] font-medium" : "text-[#aaa]"}
                  >
                    {qualifiesFreeDelivery ? (
                      "Complimentary delivery unlocked"
                    ) : (
                      <>
                        Add <b>${(FREE_DELIVERY_THRESHOLD - subtotal).toFixed(2)}</b> more for{" "}
                        <b>FREE delivery</b>
                      </>
                    )}
                  </span>
                </div>
                <div className="flex items-start gap-2 text-[11px] leading-relaxed">
                  <Gift className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#f4b8c8]" />
                  <span
                    className={qualifiesFreeGift ? "text-[#f4b8c8] font-medium" : "text-[#aaa]"}
                  >
                    {qualifiesFreeGift ? (
                      "Complimentary gift included 🎁"
                    ) : (
                      <>
                        Add <b>${(FREE_GIFT_THRESHOLD - subtotal).toFixed(2)}</b> more to unlock a{" "}
                        <b>FREE gift 🎁</b>
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 flex justify-between items-baseline gap-3">
                <span className="font-display text-xl sm:text-2xl text-white shrink-0">Total</span>
                <span className="font-display text-2xl sm:text-3xl tabular-nums text-white">
                  <AnimatedNumber value={total} prefix="$" />
                </span>
              </div>
            </div>

            {/* WALLET / CASHBACK */}
            <div
              className="foil-card relative overflow-hidden rounded-2xl p-4 sm:p-5 text-white shadow-[0_0_30px_rgba(244,184,200,0.03)]"
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty(
                  "--mx",
                  `${((e.clientX - r.left) / r.width) * 100}%`,
                );
                e.currentTarget.style.setProperty(
                  "--my",
                  `${((e.clientY - r.top) / r.height) * 100}%`,
                );
              }}
            >
              <div className="foil-spot" />
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f4b8c8]/10 border border-[#f4b8c8]/30 shrink-0">
                      <Wallet className="w-4 h-4 text-[#f4b8c8]" />
                    </div>
                    <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ffdae3] truncate">
                      Rewards Wallet
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-semibold text-[#f4b8c8] tabular-nums">
                      {!user ? (
                        "—"
                      ) : pointsLoading ? (
                        "…"
                      ) : (
                        <AnimatedNumber value={points} decimals={0} suffix=" pts" />
                      )}
                    </span>
                    {user && (
                      <button
                        type="button"
                        onClick={handleRefreshPoints}
                        disabled={pointsLoading || pointsRefreshing}
                        title="Refresh wallet balance"
                        className="text-[#888] hover:text-[#f4b8c8] transition-colors disabled:opacity-40"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${pointsRefreshing ? "animate-spin" : ""}`}
                        />
                      </button>
                    )}
                  </div>
                </div>

                {!user ? (
                  <div className="flex items-start gap-2 text-[11px] text-[#aaa] leading-relaxed">
                    <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#f4b8c8]" />
                    <span>
                      <button
                        type="button"
                        onClick={() => nav("/login", { state: { from: location.pathname } })}
                        className="text-[#f4b8c8] font-medium underline underline-offset-2 hover:text-white transition-colors"
                      >
                        Sign in
                      </button>{" "}
                      to earn <b className="text-white">{willEarn} pts</b> cashback on this order
                      and redeem your wallet balance.
                    </span>
                  </div>
                ) : pointsLoading ? (
                  <div className="flex items-center gap-2 text-xs text-[#888]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading your balance…
                  </div>
                ) : canRedeem ? (
                  <>
                    <input
                      type="range"
                      min={0}
                      max={maxRedeemSteps}
                      step={MIN_REDEEM_POINTS}
                      value={validRedeem}
                      onChange={(e) => setRedeemValue(Number(e.target.value))}
                      className="w-full cursor-pointer slider-pink"
                    />
                    <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-[#aaa] mt-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setRedeemValue(0)}
                        className="underline underline-offset-2 hover:text-[#f4b8c8] transition-colors shrink-0"
                      >
                        Clear
                      </button>
                      <span className="font-medium text-white text-center flex-1 min-w-[9rem]">
                        Redeem {validRedeem} pts = −${discount.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRedeemValue(999999)}
                        className="underline underline-offset-2 hover:text-[#f4b8c8] transition-colors shrink-0"
                      >
                        Max
                      </button>
                    </div>
                  </>
                ) : (
                  <div>
                    <p className="text-[11px] text-[#aaa] mb-2 leading-relaxed">
                      Earn {Math.max(0, MIN_REDEEM_POINTS - points)} more pts to unlock wallet
                      redemption ({MIN_REDEEM_POINTS} pts = $1).
                    </p>
                    <div className="h-1.5 w-full rounded-full bg-[#222] overflow-hidden border border-white/5">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#f4b8c8] to-[#ffdae3] transition-all duration-500 shadow-[0_0_10px_#f4b8c8]"
                        style={{ width: `${redeemProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {user && (
                  <div className="mt-4 pt-4 border-t border-white/10 space-y-2">
                    <div className="flex items-center gap-2 text-[11px] text-[#f4b8c8] font-medium flex-wrap">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        You'll earn <b className="tabular-nums">{willEarn} pts</b> cashback from
                        this order
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[#888] flex-wrap">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#555] shrink-0" />
                      <span>
                        Balance after this order:{" "}
                        <b className="text-white tabular-nums">{balanceAfterOrder} pts</b>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Perks strip */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 text-[9px] sm:text-[10px] text-[#aaa]">
              <div className="flex items-center justify-center gap-1.5 rounded-full bg-[#111] border border-white/10 px-2 sm:px-3 py-1.5 text-center">
                <ShieldCheck className="w-3.5 h-3.5 text-[#f4b8c8] shrink-0" />
                <span className="truncate">Secure &amp; Encrypted</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 rounded-full bg-[#111] border border-white/10 px-2 sm:px-3 py-1.5 text-center">
                <Truck className="w-3.5 h-3.5 text-[#f4b8c8] shrink-0" />
                <span className="truncate">Lebanon delivery</span>
              </div>
            </div>

            {/* Checkout Now — bottom */}
            <button
              type="submit"
              disabled={loading || verifiedItems.length === 0}
              className="cta-premium w-full !py-4 sm:!py-5 text-xs sm:text-base uppercase tracking-widest"
            >
              {loading ? (
                <Loader2 className="animate-spin w-5 h-5 shrink-0" />
              ) : (
                <Lock className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate font-semibold">
                {loading ? "Processing..." : `Checkout Now • $${total.toFixed(2)}`}
              </span>
              {!loading && <ArrowRight className="w-4 h-4 shrink-0" />}
            </button>

            <div className="flex justify-center items-center gap-2 text-[9px] sm:text-[10px] text-[#666] uppercase tracking-widest text-center">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Your details are encrypted and used only to fulfil this order</span>
            </div>
          </div>
        </aside>
      </form>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Inter:wght@300;400;500;600;700&display=swap');

        .lux { font-family: 'Inter', system-ui, sans-serif; }
        .font-display { font-family: 'Cormorant Garamond', Georgia, serif; }

        .fld {
          width: 100%;
          padding-left: 2.5rem;
          padding-bottom: 0.75rem;
          background: transparent;
          border-bottom: 1px solid rgba(255,255,255,0.1);
          outline: none;
          transition: border-color .2s;
          font-size: 16px;
          color: #ffffff;
        }
        .fld:focus { border-color: #f4b8c8; }
        .fld::placeholder { color: rgba(255,255,255,0.2); }

        .fade-up {
          opacity: 0;
          animation: fadeUp .6s cubic-bezier(.16,1,.3,1) forwards;
          will-change: transform, opacity;
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .card-rise {
          opacity: 0;
          animation: cardRise .7s cubic-bezier(.16,1,.3,1) forwards;
          animation-delay: 120ms;
          will-change: transform, opacity;
        }
        @keyframes cardRise {
          from { opacity: 0; transform: translateY(22px) scale(.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .grow-line {
          width: 0;
          animation: growLine 1s cubic-bezier(.16,1,.3,1) forwards;
          animation-delay: 100ms;
        }
        @keyframes growLine { from { width: 0; } to { width: 4rem; } }

        .pop-in { animation: popIn .4s cubic-bezier(.34,1.56,.64,1) both; }
        @keyframes popIn { from { transform: scale(0); } to { transform: scale(1); } }

        @media (prefers-reduced-motion: reduce) {
          .fade-up, .card-rise, .grow-line, .pop-in { animation: none !important; opacity: 1 !important; width: auto !important; }
        }

        /* Black & Pink Premium Button */
        .cta-premium {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          padding: 1rem 1.5rem;
          border-radius: 1rem;
          background: linear-gradient(120deg, #111, #1a1a1a 45%, #111);
          color: #f4b8c8;
          border: 1px solid rgba(244,184,200,0.3);
          transition: transform .25s ease, box-shadow .25s ease, background-position .6s ease;
          background-size: 200% 100%;
          background-position: 0% 0%;
          overflow: hidden;
        }
        .cta-premium::after {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(115deg, transparent 40%, rgba(244,184,200,0.2) 50%, transparent 60%);
          transform: translateX(-120%);
          transition: transform .7s ease;
        }
        .cta-premium:hover:not(:disabled)::after { transform: translateX(120%); }
        .cta-premium:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 10px 25px rgba(244,184,200,0.15);
          background-position: 100% 0%;
          border-color: rgba(244,184,200,0.6);
        }
        .cta-premium:active:not(:disabled) { transform: translateY(0) scale(.98); }
        .cta-premium:disabled { opacity: .4; cursor: not-allowed; border-color: rgba(255,255,255,0.1); color: #888; }

        /* Sleek Foil Card for Wallet */
        .foil-card {
          background: linear-gradient(155deg, #111 0%, #161616 55%, #0a0a0a 100%);
          border: 1px solid rgba(244,184,200,0.2);
          --mx: 50%;
          --my: 50%;
        }
        .foil-card::before {
          content: "";
          position: absolute;
          inset: -50% -20%;
          background: linear-gradient(115deg, transparent 35%, rgba(244,184,200,0.08) 48%, rgba(244,184,200,0.08) 52%, transparent 65%);
          animation: shimmer 5s ease-in-out infinite;
          pointer-events: none;
        }
        .foil-spot {
          position: absolute;
          inset: 0;
          background: radial-gradient(220px circle at var(--mx) var(--my), rgba(244,184,200,0.12), transparent 70%);
          transition: opacity .3s ease;
          pointer-events: none;
        }
        @keyframes shimmer {
          0% { transform: translateX(-30%); }
          50% { transform: translateX(30%); }
          100% { transform: translateX(-30%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .foil-card::before { animation: none; }
        }

        /* Ambient Orbs - Pink */
        .orb {
          position: absolute;
          border-radius: 9999px;
          filter: blur(80px);
          will-change: transform;
        }
        .orb-a {
          width: 420px; height: 420px;
          background: radial-gradient(circle, rgba(244,184,200,0.15), transparent 70%);
          top: -120px; left: -100px;
          animation: floatA 22s ease-in-out infinite;
        }
        .orb-b {
          width: 360px; height: 360px;
          background: radial-gradient(circle, rgba(255,218,227,0.1), transparent 70%);
          bottom: -140px; right: -80px;
          animation: floatB 26s ease-in-out infinite;
        }
        @keyframes floatA {
          0%, 100% { transform: translate3d(0,0,0); }
          50% { transform: translate3d(40px, 60px, 0); }
        }
        @keyframes floatB {
          0%, 100% { transform: translate3d(0,0,0); }
          50% { transform: translate3d(-50px, -40px, 0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .orb-a, .orb-b { animation: none; }
        }

        /* Custom Slider */
        .slider-pink {
          -webkit-appearance: none;
          height: 4px; border-radius: 9999px; background: #222; 
        }
        .slider-pink::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 16px;
          height: 16px;
          border-radius: 9999px;
          background: linear-gradient(135deg, #ffdae3, #f4b8c8);
          box-shadow: 0 0 10px rgba(244,184,200,0.5);
          cursor: pointer;
          border: 2px solid #000;
        }
        .slider-pink::-moz-range-thumb {
          width: 16px;
          height: 16px;
          border: 2px solid #000;
          border-radius: 9999px;
          background: linear-gradient(135deg, #ffdae3, #f4b8c8);
          box-shadow: 0 0 10px rgba(244,184,200,0.5);
          cursor: pointer;
        }
      `}</style>
    </div>
  );
}

function Field({
  icon,
  children,
  delay,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  delay?: string;
}) {
  return (
    <div className="relative group fade-up" style={{ animationDelay: delay || "0ms" }}>
      <div className="absolute left-0 top-3 text-[#555] group-focus-within:text-[#f4b8c8] transition-colors">
        {icon}
      </div>
      {children}
    </div>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={`flex justify-between items-center gap-3 ${accent ? "text-[#f4b8c8] font-medium" : "text-[#aaa]"}`}
    >
      <span className="min-w-0 truncate">{label}</span>
      <span className="tabular-nums shrink-0">{value}</span>
    </div>
  );
}

function AnimatedNumber({
  value,
  decimals = 2,
  prefix = "",
  suffix = "",
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    if (from === to) return;
    const duration = 450;
    const start = performance.now();
    let raf = 0;
    function tick(now: number) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else prevRef.current = to;
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </>
  );
}
