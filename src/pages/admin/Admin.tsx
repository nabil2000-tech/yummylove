import { memo, Suspense, useCallback, Component, useMemo } from "react";
import { NavLink, Outlet, Navigate, useLocation } from "react-router-dom";
// Ensure these imports match your actual local paths
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const ADMIN_NAVIGATION = [
  { path: "products", label: "Products" },
  { path: "orders", label: "Orders" },
  { path: "categories", label: "Categories" },
  { path: "promos", label: "Promo Codes" },
  { path: "banners", label: "Banners" },
  { path: "customers", label: "Customers" },
  { path: "reviews", label: "Reviews" },
  { path: "settings", label: "Settings" },
];

export default function AdminDashboard() {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingState />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!isAdmin) return <AccessDenied />;

  return (
    <div
      // Using 100dvh for iOS Safari, global transparent tap highlight
      className="min-h-[100dvh] bg-gradient-to-b from-[#fff7f9] to-[#fdeef2] text-slate-800 selection:bg-pink-200 flex flex-col md:flex-row p-0 md:p-6 lg:p-8 gap-6 [&_*]:[-webkit-tap-highlight-color:transparent]"
    >
      {/* Navigation Sidebar (Desktop) & Top Bar (Mobile) */}
      <aside className="w-full md:w-[240px] lg:w-[260px] md:sticky md:top-8 md:h-[calc(100dvh-4rem)] md:overflow-y-auto no-scrollbar z-20 bg-white/60 md:bg-transparent backdrop-blur-xl md:backdrop-blur-none border-b border-pink-100/50 md:border-none sticky top-0 flex-shrink-0 pt-4 md:pt-0">
        <div className="mb-6 hidden md:block px-2">
          <h2 className="text-xs font-black uppercase tracking-widest text-[#c98aa0]">
            Management Suite
          </h2>
          <div className="mt-3 h-1 w-12 bg-gradient-to-r from-pink-400 to-pink-100 rounded-full" />
        </div>

        {/* Mobile: Horizontal scroll with snap-x | Desktop: Vertical flex column */}
        <nav className="flex items-center md:items-stretch overflow-x-auto md:overflow-visible no-scrollbar snap-x snap-mandatory md:flex-col gap-2 p-3 md:p-0">
          {ADMIN_NAVIGATION.map((item) => (
            <AdminNavLink key={item.path} to={item.path} label={item.label} />
          ))}
        </nav>
      </aside>

      {/* Main Content Area */}
      <section className="flex-1 w-full min-w-0 px-3 pb-6 md:p-0 flex flex-col">
        <div className="relative flex-1 w-full rounded-3xl border border-white/80 bg-white/70 p-4 sm:p-6 lg:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] backdrop-blur-2xl min-h-[70vh] md:min-h-[600px] overflow-hidden flex flex-col transition-all will-change-transform">
          <RouteErrorBoundary key={location.pathname}>
            <Suspense fallback={<PanelSkeleton />}>
              <Outlet />
            </Suspense>
          </RouteErrorBoundary>
        </div>
      </section>
    </div>
  );
}

// ----------------------------------------------------------------------
// Memoized Navigation Link (Optimized for Mobile Touch)
// ----------------------------------------------------------------------
const AdminNavLink = memo(function AdminNavLink({ to, label }: { to: string; label: string }) {
  const prefetch = useCallback(() => {
    // Optional: lazy loading chunk prefetch logic
  }, []);

  return (
    <NavLink
      to={to}
      onMouseEnter={prefetch}
      onTouchStart={prefetch}
      className={({ isActive, isPending }) =>
        cn(
          "relative flex-shrink-0 md:flex-shrink snap-start touch-manipulation select-none flex items-center justify-center md:justify-start rounded-2xl border px-5 py-3 text-sm font-bold transition-all duration-300 ease-out outline-none focus:outline-none",
          isActive
            ? "bg-pink-500 text-white border-pink-500 shadow-[0_8px_16px_-6px_rgba(236,72,153,0.4)] md:translate-x-1"
            : isPending
              ? "bg-pink-50 animate-pulse text-pink-400 border-pink-100"
              : "bg-white/80 text-slate-500 border-white/40 hover:bg-white hover:text-pink-600 hover:border-pink-200 hover:shadow-sm active:bg-pink-50 active:scale-[0.97]",
        )
      }
    >
      {label}
    </NavLink>
  );
});

// ----------------------------------------------------------------------
// High-End Mobile-Friendly Table Component (Lag-Free)
// ----------------------------------------------------------------------
// Usage example: <HighEndMobileTable headers={['ID', 'Name', 'Price']} data={data} renderRow={(item) => ...} />

export const HighEndMobileTable = memo(function HighEndMobileTable({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="w-full rounded-2xl border border-pink-100/50 bg-white/50 shadow-sm overflow-hidden">
      {/* hardware accelerated smooth scrolling for mobile */}
      <div
        className="w-full overflow-x-auto no-scrollbar overscroll-x-contain"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        <table className="w-full text-left border-collapse whitespace-nowrap">
          <thead>
            <tr className="bg-pink-50/50 border-b border-pink-100/50">
              {headers.map((header, idx) => (
                <th
                  key={idx}
                  className={cn(
                    "px-4 py-4 text-xs font-bold uppercase tracking-wider text-pink-400",
                    // If it's the last header (usually Actions), make it sticky on mobile
                    idx === headers.length - 1 &&
                      "sticky right-0 bg-pink-50/90 backdrop-blur-md shadow-[-4px_0_12px_rgba(0,0,0,0.02)] text-center w-[120px]",
                  )}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-pink-100/30">{children}</tbody>
        </table>
      </div>
    </div>
  );
});

// Example Table Row (Memoized for fast rendering)
export const HighEndTableRow = memo(function HighEndTableRow({
  rowData,
  onAction,
}: {
  rowData: any[];
  onAction: () => void;
}) {
  return (
    <tr className="transition-colors hover:bg-white/60 group">
      {rowData.map((data, idx) => (
        <td key={idx} className="px-4 py-4 text-sm font-medium text-slate-600">
          {data}
        </td>
      ))}
      {/* Sticky Action Column so buttons are ALWAYS visible on mobile */}
      <td className="sticky right-0 bg-white/80 group-hover:bg-white/95 backdrop-blur-md px-4 py-3 text-center shadow-[-4px_0_12px_rgba(0,0,0,0.02)] transition-colors border-l border-pink-50/50">
        <button
          onClick={onAction}
          className="touch-manipulation rounded-xl bg-pink-100 text-pink-600 px-4 py-2 text-xs font-bold transition-all hover:bg-pink-500 hover:text-white active:scale-95 shadow-sm outline-none"
        >
          Manage
        </button>
      </td>
    </tr>
  );
});

// ----------------------------------------------------------------------
// Robust Error Boundary
// ----------------------------------------------------------------------
class RouteErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: unknown) {
    console.error("Admin route failed to load:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-center space-y-4 p-8 animate-in fade-in zoom-in duration-500">
          <div className="h-16 w-16 rounded-full bg-red-100 flex items-center justify-center text-red-500 mb-2">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-8 w-8"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <h3 className="text-xl font-black text-slate-800">Module failed to load</h3>
          <p className="text-sm text-slate-500 max-w-sm">
            This usually happens after a system update or network drop.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 touch-manipulation select-none rounded-2xl bg-slate-900 px-6 py-3 text-sm font-bold text-white transition-all hover:bg-slate-800 hover:shadow-lg active:scale-95 outline-none"
          >
            Reload Dashboard
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ----------------------------------------------------------------------
// Fallback UI Components
// ----------------------------------------------------------------------
function LoadingState() {
  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-gradient-to-b from-[#fff7f9] to-[#fdeef2] space-y-4 [&_*]:[-webkit-tap-highlight-color:transparent]">
      <div className="relative flex items-center justify-center h-16 w-16">
        <div className="absolute inset-0 rounded-full border-4 border-pink-100"></div>
        <div className="absolute inset-0 rounded-full border-4 border-pink-500 border-t-transparent animate-spin"></div>
      </div>
      <p className="text-sm font-bold text-pink-400 animate-pulse tracking-wide uppercase">
        Securing Connection...
      </p>
    </div>
  );
}

function AccessDenied() {
  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-gradient-to-b from-[#fff7f9] to-[#fdeef2] px-4 text-center [&_*]:[-webkit-tap-highlight-color:transparent]">
      <div className="h-20 w-20 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-6 shadow-inner">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-10 w-10"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
      </div>
      <h2 className="text-2xl font-black text-slate-800 mb-2">Access Restricted</h2>
      <p className="text-slate-500 max-w-md">
        You require administrator privileges to access this dashboard. Please switch to an
        authorized account.
      </p>
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div className="w-full h-full flex flex-col space-y-6 animate-pulse">
      <div className="h-8 bg-pink-50/80 rounded-xl w-1/3"></div>
      <div className="h-[200px] bg-pink-50/50 rounded-2xl w-full"></div>
      <div className="h-[300px] bg-pink-50/50 rounded-2xl w-full"></div>
    </div>
  );
}
