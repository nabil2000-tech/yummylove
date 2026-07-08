import { useEffect, useState } from "react";
import {
  Download,
  CheckCircle2,
  Wifi,
  BellRing,
  ShieldCheck,
  Gauge,
  ArrowRight,
} from "lucide-react";
import { useInstall } from "@/hooks/useInstall";
import { Link } from "react-router-dom";

export default function InstallAndroid() {
  const { triggerInstall, isAvailable, isInstalled, isInstalling } = useInstall();
  const [success, setSuccess] = useState(false);
  const [notChrome, setNotChrome] = useState(false);
  const [blockedByBrowser, setBlockedByBrowser] = useState(false);

  useEffect(() => {
    try {
      const ua = navigator.userAgent.toLowerCase();
      const isIOS = /iphone|ipad|ipod/.test(ua);
      if (isIOS) {
        window.location.replace("/iphone");
        return;
      }
      const isChromium = /chrome|edg|samsungbrowser|opr\//.test(ua) && !/fxios|firefox/.test(ua);
      setNotChrome(!isChromium);
    } catch {
      setNotChrome(false);
    }
  }, []);

  // Fires the real native install prompt the instant the button is tapped —
  // no artificial delay, no simulated state.
  const handleInstall = async () => {
    setBlockedByBrowser(false);
    const ok = await triggerInstall();
    if (ok) {
      setSuccess(true);
      setTimeout(() => (window.location.href = "/"), 1800);
    } else {
      setBlockedByBrowser(true);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-rose-50/40 to-white px-5 py-10">
      <style>{`
        @keyframes icon-drop {
          0%   { transform: translateY(-30px) scale(0.7); opacity: 0; }
          60%  { transform: translateY(4px) scale(1.05); opacity: 1; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes pulse-ring {
          0%   { box-shadow: 0 0 0 0 rgba(244,63,94,0.35); }
          100% { box-shadow: 0 0 0 14px rgba(244,63,94,0); }
        }
        .icon-drop { animation: icon-drop 900ms cubic-bezier(.2,.9,.3,1.2) both; }
        .ring-pulse { animation: pulse-ring 2.2s ease-out infinite; }
      `}</style>

      <div className="max-w-md mx-auto">
        {/* Phone mockup */}
        <div className="mx-auto w-[172px] select-none">
          <div className="rounded-[28px] border-[3px] border-rose-100 bg-white p-2 shadow-xl shadow-rose-100/60">
            <div className="rounded-[20px] bg-neutral-50 aspect-[9/17] p-2.5 grid grid-cols-4 gap-2 content-start overflow-hidden border border-neutral-100">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="w-full aspect-square rounded-[9px] bg-neutral-100" />
              ))}
              <div className="w-full aspect-square rounded-[9px] overflow-hidden ring-2 ring-rose-400 icon-drop bg-white">
                <img src="/logo.png" alt="" className="w-full h-full object-cover" />
              </div>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={`b-${i}`} className="w-full aspect-square rounded-[9px] bg-neutral-100" />
              ))}
            </div>
          </div>
        </div>

        <div className="text-center mt-7">
          <p className="uppercase tracking-[0.22em] text-[11px] text-rose-500 font-bold">
            Yummy Products &middot; Lebanon
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-neutral-900">
            Landing on your <span className="text-rose-500">home screen</span>
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            No app store detour. Tap once and confirm — that's it.
          </p>

          {isInstalled && (
            <div className="mt-5 inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-full text-sm font-semibold">
              <CheckCircle2 size={16} /> Already installed
            </div>
          )}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3">
          <Feature icon={<Gauge size={18} />} title="Instant load" />
          <Feature icon={<Wifi size={18} />} title="Works offline" />
          <Feature icon={<BellRing size={18} />} title="Order alerts" />
          <Feature icon={<ShieldCheck size={18} />} title="Safe & private" />
        </div>

        <div className="mt-8 bg-white rounded-3xl shadow-xl shadow-rose-100/50 border border-rose-100 p-6">
          <p className="text-[11px] uppercase tracking-[0.2em] text-neutral-400 font-semibold">
            {isInstalling ? "Installing now" : isInstalled ? "Done" : "Ready"}
          </p>
          <h2 className="text-xl font-bold mt-1 text-neutral-900">
            {isInstalling
              ? "Almost there…"
              : isInstalled
                ? "Welcome in"
                : "One tap, and it's on your phone"}
          </h2>

          <button
            onClick={handleInstall}
            disabled={!isAvailable || isInstalling || isInstalled}
            className={`mt-5 w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition active:scale-[0.98]
              ${
                isAvailable && !isInstalled
                  ? "bg-gradient-to-r from-rose-500 to-rose-400 text-white ring-pulse"
                  : "bg-neutral-100 text-neutral-400 cursor-not-allowed"
              }`}
          >
            <Download size={18} />
            {isInstalling
              ? "Installing…"
              : isInstalled
                ? "Installed"
                : isAvailable
                  ? "Install App"
                  : "Preparing install…"}
          </button>

          {!isAvailable && !isInstalled && (
            <p className="mt-3 text-xs text-neutral-400 text-center">
              {notChrome
                ? "Open this page in Chrome for the best install experience."
                : "Getting things ready — scroll a little or check back in a few seconds."}
            </p>
          )}

          {blockedByBrowser && !isInstalled && (
            <p className="mt-3 text-xs text-amber-600 text-center">
              Chrome held back the prompt this time. Tap the button again, or use Chrome's menu ⋮ →{" "}
              <b>Install app</b>.
            </p>
          )}
        </div>

        <div className="mt-5 bg-white rounded-2xl border border-rose-100 p-5">
          <h3 className="text-sm font-semibold text-neutral-900">Manual method</h3>
          <p className="mt-1 text-xs text-neutral-500">
            Chrome menu ⋮ → <b className="text-neutral-700">Install app</b> or{" "}
            <b className="text-neutral-700">Add to Home screen</b>.
          </p>
        </div>

        <Link
          to="/iphone"
          className="mt-6 flex items-center justify-center gap-2 text-sm text-rose-500 font-semibold"
        >
          Using an iPhone? <ArrowRight size={14} />
        </Link>
      </div>

      {success && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] px-6">
          <div className="bg-white border border-rose-100 rounded-3xl p-8 text-center max-w-xs shadow-2xl">
            <CheckCircle2 size={52} className="text-emerald-500 mx-auto" />
            <h2 className="mt-3 text-2xl font-bold text-neutral-900">Installed!</h2>
            <p className="text-sm text-neutral-500 mt-1">Opening your app…</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Feature({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="rounded-2xl p-3 border border-rose-100 bg-white flex items-center gap-2 shadow-sm">
      <div className="text-rose-500">{icon}</div>
      <span className="text-sm font-semibold text-neutral-700">{title}</span>
    </div>
  );
}
