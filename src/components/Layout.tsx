import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Search,
  ShoppingCart,
  User,
  Menu,
  X,
  Package,
  Clock,
  CheckCircle2,
  ShieldAlert,
  HeartHandshake,
  ChevronDown,
  ChevronUp,
  MapPin,
  Box,
  Calendar,
  DollarSign,
  ExternalLink,
  Sparkles,
  RefreshCw,
  LogIn,
  Gem,
  Wallet,
  Truck,
} from "lucide-react";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { supabase, type Category } from "@/lib/supabase";
import { useQuery } from "@tanstack/react-query";
import { useSiteSettings } from "@/lib/site-settings";
import { usePoints } from "@/hooks/usePoints";
import { optimizeImageUrl, getPlaceholder } from "@/lib/images";
import WhatsAppFloat from "./WhatsAppFloat";
import SiteFooter from "./SiteFooter";
import DeliveryProgress from "./DeliveryProgress";
import CartAddPopup from "./CartAddPopup";
import { useRealtimeSync } from "@/lib/realtime";

/** Locks background scrolling while a modal/drawer is open, and restores the
 * exact scroll position on close. Without this, the page behind a "fixed"
 * mobile menu or drawer can still scroll, which is what makes it feel
 * broken or lets buttons underneath get tapped by mistake. */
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

// Memoized PromoBar with CSS animation instead of JS
function PromoBar() {
  const messages = [
    "✨ Delivery all over Lebanon for $4",
    "🚚 Free Delivery over $100",
    "🎁 Free Gift over $50",
  ];
  const full = useMemo(() => [...messages, ...messages, ...messages, ...messages], []);

  return (
    <div className="bg-zinc-950 text-white overflow-hidden border-b border-zinc-900 select-none backdrop-blur-md bg-opacity-95">
      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .scroll-marquee {
          animation: marquee 40s linear infinite;
          will-change: transform;
        }
        .scroll-marquee:hover {
          animation-play-state: paused;
        }
      `}</style>
      <div className="flex whitespace-nowrap scroll-marquee py-2.5 text-xs font-semibold uppercase tracking-widest text-zinc-200">
        {full.map((m, i) => (
          <span key={i} className="mx-8 flex items-center gap-2 flex-shrink-0">
            {m}
          </span>
        ))}
      </div>
    </div>
  );
}

/** High-performance, format/size-agnostic image component:
 * - Requests a modern-format (WebP), width-capped variant via the shared
 *   image-proxy helpers, instead of shipping whatever raw file was
 *   uploaded — this is most of the real-world speed win.
 * - Paints a tiny blurred placeholder immediately so there's never a blank
 *   box while the real image streams in.
 * - On failure, does ONE silent retry (covers a flaky connection / cold
 *   CDN edge) before falling back to a soft branded placeholder tile —
 *   never the browser's broken-image icon, never an unexplained blank
 *   space, and never an infinite retry loop.
 */
function OptimizedImage({
  src,
  alt,
  className,
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(src ? "loading" : "error");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setStatus(src ? "loading" : "error");
    setAttempt(0);
  }, [src]);

  const optimizedSrc = useMemo(() => {
    if (!src) return "";
    const withCacheBust = attempt > 0 ? `${src}${src.includes("?") ? "&" : "?"}_r=${attempt}` : src;
    return optimizeImageUrl(withCacheBust, { width: 240, quality: 85, format: "webp" });
  }, [src, attempt]);

  const placeholderSrc = useMemo(() => (src ? getPlaceholder(src) : ""), [src]);

  if (!src || status === "error") {
    return (
      <div
        className={`${className || ""} flex items-center justify-center bg-gradient-to-br from-pink-100 to-pink-50 text-pink-300`}
        title={src ? "Image unavailable" : undefined}
      >
        <Sparkles className="w-1/2 h-1/2 opacity-50" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className={`${className || ""} relative overflow-hidden`}>
      {status === "loading" && placeholderSrc && (
        <img
          src={placeholderSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-contain scale-110 blur-md"
        />
      )}
      <img
        src={optimizedSrc}
        alt={alt}
        onLoad={() => setStatus("loaded")}
        onError={() => {
          if (attempt < 1) {
            // One silent retry with a cache-busting param before giving up —
            // covers transient network blips instead of treating them as a
            // permanently missing file.
            setAttempt((a) => a + 1);
          } else {
            setStatus("error");
          }
        }}
        className={`relative w-full h-full object-contain transition-opacity duration-300 ${
          status === "loaded" ? "opacity-100" : "opacity-0"
        }`}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "auto"}
      />
    </div>
  );
}

export default function Layout() {
  const { count } = useCart();
  const { user, isAdmin } = useAuth();
  const { points, loading: pointsLoading } = usePoints();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const settings = useSiteSettings();
  useRealtimeSync();

  // Lock background scroll while either the mobile menu or the profile
  // drawer is open — on phones, a "fixed" overlay without this can still
  // let the page behind it scroll, which is what makes an overlay feel
  // broken or lets buttons underneath get tapped by mistake.
  useBodyScrollLock(open || profileOpen);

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
    staleTime: 1000 * 60 * 30,
  });

  // Optimized order query with instant refetch
  const {
    data: userOrders = [],
    isLoading: loadingOrders,
    refetch: refetchLiveOrders,
    isFetching: fetchingOrders,
  } = useQuery({
    queryKey: ["customer-order-history", user?.id, user?.email],
    queryFn: async () => {
      let combinedOrders: any[] = [];

      if (user?.id) {
        let query = supabase
          .from("orders")
          .select(
            "id, created_at, total, status, items, city, customer_phone, points_earned, points_redeemed",
          );

        if (user?.email) {
          query = query.or(
            `user_id.eq.${user.id},customer_email.eq.${user.email.toLowerCase().trim()}`,
          );
        } else {
          query = query.eq("user_id", user.id);
        }

        const { data } = await query.order("created_at", { ascending: false }).limit(20);
        if (data) combinedOrders = [...data];
      }

      try {
        const localSavedRaw = localStorage.getItem("yummy_guest_orders");
        if (localSavedRaw) {
          const localIds: string[] = JSON.parse(localSavedRaw);
          if (Array.isArray(localIds) && localIds.length > 0) {
            const { data: guestData } = await supabase
              .from("orders")
              .select(
                "id, created_at, total, status, items, city, customer_phone, points_earned, points_redeemed",
              )
              .in(
                "id",
                localIds.map((x) => Number(x)).filter((x) => Number.isFinite(x)),
              );

            if (guestData) {
              guestData.forEach((go) => {
                if (go && go.id && !combinedOrders.some((co) => co?.id === go.id)) {
                  combinedOrders.push(go);
                }
              });
            }
          }
        }
      } catch (e) {
        console.error("Session lookup sync caught structural error cleanly:", e);
      }

      return combinedOrders.sort((a, b) => {
        const dateA = a?.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b?.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA;
      });
    },
    enabled: true,
    staleTime: 0,
  });

  // Instant refetch on profile open
  useEffect(() => {
    if (profileOpen) {
      refetchLiveOrders().catch((err) => console.error("Refetch structural block:", err));
    }
  }, [profileOpen, refetchLiveOrders]);

  // Close menus on route change
  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  // Memoized status badge renderer
  const parseOrderStatusBadge = useCallback((status: string) => {
    const s = status ? String(status).toLowerCase() : "pending";
    if (s === "delivered") {
      return (
        <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border border-emerald-200 shadow-xs">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Delivered
        </span>
      );
    }
    if (s === "confirmed" || s === "shipped") {
      return (
        <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border border-blue-200 shadow-xs">
          <Clock className="w-3 h-3 text-blue-600" /> {s === "shipped" ? "In Transit" : "Confirmed"}
        </span>
      );
    }
    if (s === "cancelled") {
      return (
        <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border border-rose-200 shadow-xs">
          <ShieldAlert className="w-3 h-3 text-rose-600" /> Cancelled
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border border-amber-200 shadow-xs">
        <Clock className="w-3 h-3 text-amber-600" /> Pending Review
      </span>
    );
  }, []);

  // Memoized toggle handler
  const toggleOrderExpand = useCallback((id: string) => {
    if (!id) return;
    setExpandedOrder((prev) => (prev === id ? null : id));
  }, []);

  // Memoized lifetime points calculation
  const lifetimePointsFromOrders = useMemo(
    () => userOrders.reduce((sum: number, o: any) => sum + (Number(o?.points_earned) || 0), 0),
    [userOrders],
  );

  // Memoized button handlers to prevent lag
  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = q.trim();
      if (!trimmed) return;
      navigate(`/shop?q=${encodeURIComponent(trimmed)}`);
      setSearchOpen(false);
    },
    [q, navigate],
  );

  const handleLogout = useCallback(async () => {
    await supabase.auth.signOut().catch(() => {});
    setProfileOpen(false);
  }, []);

  const handleProfileOpen = useCallback(() => {
    setProfileOpen(true);
  }, []);

  const handleMenuToggle = useCallback(() => {
    setOpen((prev) => !prev);
  }, []);

  const handleSearchToggle = useCallback(() => {
    setSearchOpen((prev) => !prev);
  }, []);

  return (
    <div className="min-h-full flex flex-col relative antialiased bg-white selection:bg-pink-100 selection:text-pink-900">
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
      `}</style>

      <header className="sticky top-0 z-40 shadow-xs backdrop-blur-md bg-opacity-90 bg-white">
        {/* Lebanon delivery notice */}
        <div className="bg-gradient-to-r from-pink-50 to-pink-100 text-pink-700 text-center text-[10px] sm:text-[11px] font-semibold tracking-wide py-1.5 px-2 border-b border-pink-200/60">
          <span className="inline-flex items-center gap-1.5">
            <Truck className="w-3 h-3 shrink-0" />
            <span>We currently deliver only inside Lebanon</span>
            <span aria-hidden>🇱🇧</span>
          </span>
        </div>

        <PromoBar />
        <DeliveryProgress />

        <div className="bg-[var(--color-pink-bg)] border-b border-pink-100/50">
          <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4 md:gap-6">
            {/* Logo */}
            <Link to="/" className="shrink-0 hover:scale-105 active:scale-100">
              <OptimizedImage
                src={settings?.logo_url || ""}
                alt="Yummy Products LB"
                priority
                className="w-12 h-12 sm:w-14 sm:h-14 md:w-20 md:h-20 rounded-full bg-white border-4 border-pink-200/60 shadow-md"
              />
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center gap-8 flex-1 justify-center text-[14px] font-semibold uppercase tracking-wider text-zinc-700">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  isActive
                    ? "text-pink-600 font-bold border-b-2 border-pink-500 pb-1"
                    : "hover:text-pink-600 pb-1"
                }
              >
                Home
              </NavLink>
              <NavLink
                to="/shop"
                end
                className={({ isActive }) =>
                  isActive
                    ? "text-pink-600 font-bold border-b-2 border-pink-500 pb-1"
                    : "hover:text-pink-600 pb-1"
                }
              >
                All Products
              </NavLink>
              {cats.slice(0, 5).map((c, i) => (
                <NavLink
                  key={c?.id ?? c?.slug ?? i}
                  to={`/shop/${c?.slug || ""}`}
                  className={({ isActive }) =>
                    isActive
                      ? "text-pink-600 font-bold border-b-2 border-pink-500 pb-1"
                      : "hover:text-pink-600 pb-1"
                  }
                >
                  {c?.name || ""}
                </NavLink>
              ))}
            </nav>

            {/* Action Buttons */}
            <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 shrink-0">
              {/* Search Button */}
              <button
                onClick={handleSearchToggle}
                aria-label="Search Space"
                className="p-2 sm:p-2.5 rounded-full bg-white/80 hover:bg-white text-zinc-800 border border-zinc-100 shadow-xs active:scale-95 touch-manipulation"
              >
                <Search className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </button>

              {/* Cart Button */}
              <Link
                to="/cart"
                className="relative p-2 sm:p-2.5 rounded-full bg-white/80 hover:bg-white text-zinc-800 border border-zinc-100 shadow-xs active:scale-95 touch-manipulation"
                aria-label="Cart Overview"
              >
                <ShoppingCart className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                {count > 0 && (
                  <span className="absolute -top-1 -right-1 bg-pink-600 text-white text-[9px] sm:text-[10px] rounded-full w-[18px] h-[18px] sm:w-5 sm:h-5 flex items-center justify-center font-extrabold shadow-sm">
                    {count}
                  </span>
                )}
              </Link>

              {/* Profile Button */}
              <button
                onClick={handleProfileOpen}
                className={`p-2 sm:p-2.5 rounded-full border shadow-xs relative flex items-center justify-center group active:scale-95 touch-manipulation ${
                  user
                    ? "bg-pink-50/50 border-pink-300 text-pink-600"
                    : "bg-white/80 border-zinc-200 text-zinc-700 hover:text-pink-600"
                }`}
                aria-label="User Profile Workspace"
              >
                <User className="w-4 h-4 sm:w-[18px] sm:h-[18px] group-hover:scale-105" />
                <span
                  className={`absolute bottom-0 right-0 w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full border-2 border-white ${user ? "bg-emerald-500" : "bg-amber-400"}`}
                />
              </button>

              {/* Admin Link */}
              {user && isAdmin && (
                <Link
                  to="/admin"
                  className="hidden md:inline-flex btn-pill bg-zinc-900 text-white text-[10px] font-bold uppercase tracking-widest px-3 py-2 hover:bg-black shadow-xs"
                >
                  Admin
                </Link>
              )}

              {/* Mobile Menu Toggle */}
              <button
                className="lg:hidden p-1.5 sm:p-2 text-zinc-800 touch-manipulation"
                onClick={handleMenuToggle}
                aria-label="Menu Viewport Toggle"
              >
                {open ? (
                  <X className="w-5 h-5 sm:w-6 sm:h-6" />
                ) : (
                  <Menu className="w-5 h-5 sm:w-6 sm:h-6" />
                )}
              </button>
            </div>
          </div>

          {/* Search Bar */}
          {searchOpen && (
            <div className="max-w-3xl mx-auto px-3 sm:px-4 pb-4 sm:pb-5 pt-1 animate-in fade-in slide-in-from-top-2 duration-300 ease-out">
              <form
                onSubmit={handleSearchSubmit}
                className="flex gap-2 bg-white p-1.5 rounded-2xl shadow-md border border-pink-100"
              >
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  autoFocus
                  placeholder="Search luxury products, sets and cosmetics..."
                  className="flex-1 min-w-0 rounded-xl px-3 sm:px-4 py-2.5 bg-zinc-50/50 outline-none border-none text-sm placeholder:text-zinc-400"
                />
                <button
                  className="shrink-0 bg-zinc-900 hover:bg-black text-white text-xs font-bold uppercase tracking-wider px-4 sm:px-5 rounded-xl touch-manipulation"
                  type="submit"
                >
                  Search
                </button>
              </form>
            </div>
          )}

          {/* Mobile Navigation */}
          {open && (
            <nav className="lg:hidden bg-white/95 backdrop-blur-md border-t border-pink-100 px-5 py-6 flex flex-col gap-3 animate-in fade-in slide-in-from-top-3 duration-300 shadow-inner max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain">
              <Link
                to="/"
                className="text-sm font-bold uppercase tracking-wider text-zinc-800 py-1 border-b border-zinc-50"
              >
                Home
              </Link>
              <Link
                to="/shop"
                className="text-sm font-bold uppercase tracking-wider text-zinc-800 py-1 border-b border-zinc-50"
              >
                All Products
              </Link>
              {cats.map((c, i) => (
                <Link
                  key={c?.id ?? c?.slug ?? i}
                  to={`/shop/${c?.slug || ""}`}
                  className="py-1.5 pl-3 border-l-2 border-pink-400 text-zinc-600 text-xs uppercase tracking-wide font-medium"
                >
                  {c?.name || ""}
                </Link>
              ))}

              {user && (
                <div className="flex items-center gap-2 mt-2 rounded-xl bg-gradient-to-r from-pink-50 to-pink-100/60 border border-pink-200/60 px-4 py-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-pink-400 shadow-sm shrink-0">
                    <Gem className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9px] uppercase tracking-[0.14em] text-pink-500 font-bold">
                      Reward Points
                    </div>
                    <div className="text-sm font-black text-zinc-900 tabular-nums">
                      {pointsLoading ? "…" : points.toLocaleString()}
                    </div>
                  </div>
                </div>
              )}

              <div className="border-t border-pink-100 my-2 pt-4 flex flex-col gap-2">
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="py-2 text-center text-xs font-bold uppercase tracking-widest text-white bg-pink-600 rounded-xl"
                  >
                    Admin Control Panel
                  </Link>
                )}
                {!user && (
                  <Link
                    to="/login"
                    className="py-2.5 text-center text-xs font-bold uppercase tracking-widest text-pink-600 bg-pink-50 border border-pink-100 rounded-xl flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-3.5 h-3.5" /> Sign in Account
                  </Link>
                )}
              </div>
            </nav>
          )}
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <SiteFooter />

      {/* Profile Drawer */}
      {profileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-end sm:justify-center"
          style={{ height: "100dvh" }}
        >
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setProfileOpen(false)}
          />
          <div className="relative bg-white rounded-t-3xl sm:rounded-2xl w-full sm:w-96 max-h-[85dvh] overflow-y-auto overscroll-contain shadow-2xl animate-in slide-in-from-bottom-5 sm:zoom-in-95 duration-300">
            <div className="sticky top-0 bg-white border-b border-zinc-100 px-5 sm:px-6 py-4 flex items-center justify-between rounded-t-3xl sm:rounded-t-2xl">
              <h2 className="text-lg font-bold text-zinc-900">
                {user ? `Welcome, ${user.email?.split("@")[0] || "User"}` : "Your Account"}
              </h2>
              <button
                onClick={() => setProfileOpen(false)}
                className="p-1.5 hover:bg-zinc-100 rounded-full text-zinc-600 active:scale-95 touch-manipulation"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 sm:px-6 py-5 space-y-4">
              {/* Reward Points */}
              {user && (
                <div className="bg-gradient-to-br from-pink-50 to-pink-100/60 border border-pink-200/60 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-pink-400 shadow-sm">
                      <Gem className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-[0.14em] text-pink-500 font-bold">
                        Reward Points
                      </div>
                      <div className="text-xl font-black text-zinc-900 tabular-nums">
                        {pointsLoading ? "…" : points.toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-pink-600 font-medium">
                    Lifetime earned: {lifetimePointsFromOrders.toLocaleString()}
                  </p>
                </div>
              )}

              {/* Orders Section */}
              {user && userOrders.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-900 flex items-center gap-2">
                    <Package className="w-4 h-4 text-pink-600" />
                    Order History
                    {fetchingOrders && (
                      <RefreshCw
                        className="w-3 h-3 text-pink-300 animate-spin"
                        aria-label="Syncing"
                      />
                    )}
                  </h3>
                  <div className="space-y-2 max-h-96 overflow-y-auto overscroll-contain">
                    {userOrders.map((order: any) => {
                      const total = Number(order?.total) || 0;
                      return (
                        <div
                          key={order?.id}
                          className="bg-zinc-50 rounded-xl p-3.5 border border-zinc-100 hover:border-pink-200 transition-colors"
                        >
                          <button
                            onClick={() => toggleOrderExpand(order?.id)}
                            className="w-full text-left flex items-center justify-between gap-2 active:scale-95 touch-manipulation"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="text-xs font-bold text-zinc-900">
                                  Order #{order?.id}
                                </span>
                                {parseOrderStatusBadge(order?.status)}
                              </div>
                              <div className="text-xs text-zinc-500 flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {order?.created_at
                                  ? new Date(order.created_at).toLocaleDateString()
                                  : "—"}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-sm font-bold text-zinc-900">
                                ${total.toFixed(2)}
                              </div>
                              {expandedOrder === order?.id ? (
                                <ChevronUp className="w-4 h-4 text-zinc-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-zinc-400" />
                              )}
                            </div>
                          </button>

                          {expandedOrder === order?.id && (
                            <div className="mt-3 pt-3 border-t border-zinc-200 space-y-2">
                              {order?.city && (
                                <div className="flex items-start gap-2 text-xs">
                                  <MapPin className="w-3.5 h-3.5 text-pink-600 shrink-0 mt-0.5" />
                                  <span className="text-zinc-600">{order.city}</span>
                                </div>
                              )}
                              {order?.customer_phone && (
                                <div className="flex items-start gap-2 text-xs">
                                  <Truck className="w-3.5 h-3.5 text-pink-600 shrink-0 mt-0.5" />
                                  <span className="text-zinc-600">{order.customer_phone}</span>
                                </div>
                              )}
                              {order?.items &&
                                Array.isArray(order.items) &&
                                order.items.length > 0 && (
                                  <div className="bg-white rounded-lg p-2 space-y-1">
                                    {order.items.map((item: any, idx: number) => {
                                      const lineTotal =
                                        (Number(item?.price) || 0) * (Number(item?.quantity) || 1);
                                      return (
                                        <div key={idx} className="flex justify-between text-xs">
                                          <span className="text-zinc-600">
                                            {item?.name || "Item"} x{item?.quantity || 1}
                                          </span>
                                          <span className="font-semibold text-zinc-900">
                                            ${lineTotal.toFixed(2)}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {user && userOrders.length === 0 && !loadingOrders && (
                <div className="bg-zinc-50 rounded-xl p-4 text-center">
                  <Package className="w-8 h-8 text-zinc-300 mx-auto mb-2" />
                  <p className="text-xs text-zinc-500 font-medium">
                    No orders yet. Start shopping!
                  </p>
                </div>
              )}

              {loadingOrders && (
                <div className="bg-zinc-50 rounded-xl p-4 text-center">
                  <div className="w-4 h-4 border-2 border-pink-200 border-t-pink-600 rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-zinc-500 mt-2">Loading orders...</p>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div
              className="pt-4 border-t border-zinc-100 bg-zinc-50/50 px-5 sm:px-6 pb-5 space-y-3.5"
              style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))" }}
            >
              {user ? (
                <button
                  onClick={handleLogout}
                  className="w-full py-3.5 bg-zinc-950 hover:bg-black text-white text-xs font-bold uppercase tracking-widest rounded-xl shadow-md active:translate-y-px touch-manipulation"
                >
                  Secure Account Log Out
                </button>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setProfileOpen(false)}
                  className="w-full py-3.5 bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold uppercase tracking-widest rounded-xl shadow-md text-center block active:translate-y-px touch-manipulation"
                >
                  Sign in to Sync Across Devices
                </Link>
              )}
              <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400 text-center">
                <HeartHandshake className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                <span>Handcrafted Wellness From Lebanon</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
