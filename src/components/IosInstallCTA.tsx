import { useEffect, useState } from "react";
import { X, Share, Plus, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

const DISMISS_KEY = "ios-install-cta-dismissed";
const DISMISS_DAYS = 3;

export default function IosInstallCTA() {
  const [show, setShow] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    if (!isIOS) return;

    // In-app browsers (Instagram/TikTok/FB) can't install — still show CTA
    // that routes to /iphone with Safari instructions.
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) return;

    const dismissedAt = localStorage.getItem(DISMISS_KEY);
    if (dismissedAt) {
      const elapsed = Date.now() - Number(dismissedAt);
      if (elapsed < DISMISS_DAYS * 24 * 60 * 60 * 1000) return;
    }

    const t = setTimeout(() => setShow(true), 1200);
    return () => clearTimeout(t);
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(false);
  };

  if (!show) return null;

  return (
    <>
      {expanded && (
        <div
          className="fixed inset-0 z-[9998] bg-black/50 backdrop-blur-sm animate-in fade-in"
          onClick={() => setExpanded(false)}
        />
      )}

      <div
        className={`fixed left-3 right-3 z-[9999] transition-all duration-500 ${
          expanded ? "bottom-3" : "bottom-3"
        }`}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto max-w-md bg-white rounded-3xl shadow-2xl ring-1 ring-black/5 overflow-hidden animate-in slide-in-from-bottom-6 duration-500">
          {/* Compact bar */}
          <div className="flex items-center gap-3 p-3">
            <div className="w-12 h-12 rounded-2xl overflow-hidden bg-gradient-to-br from-pink-100 to-rose-100 ring-2 ring-pink-200 shrink-0">
              <img src="/logo.png" alt="Yummy Products LB" className="w-full h-full object-cover" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-sm truncate">Get the Yummy App</div>
              <div className="text-[11px] text-neutral-500 truncate">
                Install on your iPhone — 3 quick steps
              </div>
            </div>
            <button
              onClick={() => setExpanded((v) => !v)}
              className="bg-gradient-to-r from-pink-600 to-rose-500 text-white text-xs font-bold px-3.5 py-2 rounded-full shadow-md active:scale-95 transition flex items-center gap-1"
            >
              Install <ChevronRight size={14} />
            </button>
            <button
              onClick={dismiss}
              aria-label="Dismiss"
              className="text-neutral-400 p-1 active:text-neutral-700"
            >
              <X size={16} />
            </button>
          </div>

          {/* Expanded steps */}
          {expanded && (
            <div className="border-t px-4 py-4 bg-gradient-to-b from-rose-50 to-white">
              <ol className="space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-rose-500 to-pink-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="pt-0.5 flex items-center gap-1.5 flex-wrap">
                    Tap the <Share size={15} className="text-blue-500 inline" /> Share button in
                    Safari
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-rose-500 to-pink-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span className="pt-0.5 flex items-center gap-1.5 flex-wrap">
                    Choose <Plus size={15} className="inline" /> <b>Add to Home Screen</b>
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-rose-500 to-pink-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span className="pt-0.5">
                    Tap <b>Add</b> — open Yummy from your home screen
                  </span>
                </li>
              </ol>

              <Link
                to="/iphone"
                onClick={() => setExpanded(false)}
                className="mt-4 block text-center text-xs font-semibold text-pink-600 underline underline-offset-2"
              >
                See full install guide →
              </Link>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
