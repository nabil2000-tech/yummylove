import { useEffect, useState } from "react";
import {
  Share,
  SquarePlus,
  CheckCircle2,
  Wifi,
  Smartphone,
  BellRing,
  ShieldCheck,
  ArrowRight,
  Compass,
} from "lucide-react";
import { Link } from "react-router-dom";

function isStandaloneMode(): boolean {
  try {
    const mq =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(display-mode: standalone)").matches
        : false;
    const iosStandalone =
      typeof navigator !== "undefined" && "standalone" in navigator
        ? Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
        : false;
    return mq || iosStandalone;
  } catch {
    return false;
  }
}

export default function InstallIphone() {
  const [isSafari, setIsSafari] = useState(true);
  const [isStandalone, setIsStandalone] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      const ua = navigator.userAgent.toLowerCase();
      const isIOS = /iphone|ipad|ipod/.test(ua);
      const isAndroid = /android/.test(ua);
      if (isAndroid && !isIOS) {
        window.location.replace("/android");
        return;
      }
      const safari = /safari/.test(ua) && !/crios|fxios|edgios|opios/.test(ua);
      setIsSafari(safari || !isIOS);
      setIsStandalone(isStandaloneMode());
    } catch {
      // If UA detection fails for any reason, fall back to showing the guide.
      setIsSafari(true);
    }
  }, []);

  useEffect(() => {
    if (isStandalone) return;
    const t = setInterval(() => setStep((s) => (s + 1) % 3), 2000);
    return () => clearInterval(t);
  }, [isStandalone]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-rose-50/40 to-white px-5 py-10">
      <style>{`
        @keyframes sheet-rise {
          0% { transform: translateY(100%); }
          100% { transform: translateY(0%); }
        }
        @keyframes icon-drop {
          0%   { transform: translateY(-24px) scale(0.75); opacity: 0; }
          60%  { transform: translateY(3px) scale(1.04); opacity: 1; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes soft-pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.15); }
        }
        .sheet-rise { animation: sheet-rise 450ms cubic-bezier(.2,.9,.3,1.1) both; }
        .icon-drop { animation: icon-drop 600ms cubic-bezier(.2,.9,.3,1.2) both; }
        .soft-pulse { animation: soft-pulse 1.6s ease-in-out infinite; }
      `}</style>

      <div className="max-w-md mx-auto">
        {/* Phone mockup */}
        <div className="mx-auto w-[180px]">
          <div className="rounded-[28px] border-[3px] border-rose-100 bg-white p-2 shadow-xl shadow-rose-100/60">
            <div className="relative rounded-[20px] bg-neutral-50 aspect-[9/17] overflow-hidden border border-neutral-100">
              <div className="h-6 bg-white flex items-center justify-center border-b border-neutral-100">
                <div className="w-16 h-2 rounded-full bg-neutral-200" />
              </div>

              {step === 0 && (
                <div className="p-3">
                  <div className="w-full h-10 rounded-lg bg-rose-100 mb-2" />
                  <div className="w-2/3 h-2 rounded bg-neutral-200 mb-1.5" />
                  <div className="w-1/2 h-2 rounded bg-neutral-200" />
                </div>
              )}

              <div className="absolute bottom-0 inset-x-0 h-9 bg-white border-t border-neutral-100 flex items-center justify-center">
                <Share size={16} className={`text-rose-500 ${step === 0 ? "soft-pulse" : ""}`} />
              </div>

              {step === 1 && (
                <div className="sheet-rise absolute bottom-0 inset-x-0 h-[65%] bg-white rounded-t-2xl p-3 shadow-2xl border border-neutral-100">
                  <div className="w-8 h-1 rounded-full bg-neutral-200 mx-auto mb-3" />
                  <div className="flex gap-2 mb-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="w-7 h-7 rounded-full bg-rose-50" />
                    ))}
                  </div>
                  <div className="rounded-lg bg-rose-50 flex items-center gap-2 px-2 py-2 ring-1 ring-rose-300">
                    <SquarePlus size={14} className="text-rose-600" />
                    <span className="text-[8px] font-semibold text-rose-700">
                      Add to Home Screen
                    </span>
                  </div>
                  <div className="rounded-lg bg-neutral-50 h-6 mt-1.5" />
                  <div className="rounded-lg bg-neutral-50 h-6 mt-1.5" />
                </div>
              )}

              {step === 2 && (
                <div className="p-3 grid grid-cols-4 gap-2 content-start">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="w-full aspect-square rounded-[10px] bg-neutral-100" />
                  ))}
                  <div className="w-full aspect-square rounded-[10px] overflow-hidden ring-2 ring-rose-400 icon-drop bg-white">
                    <img src="/logo.png" alt="" className="w-full h-full object-cover" />
                  </div>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={`b-${i}`}
                      className="w-full aspect-square rounded-[10px] bg-neutral-100"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="text-center mt-7">
          <p className="uppercase tracking-[0.22em] text-[11px] text-rose-500 font-bold">
            Yummy Products &middot; Lebanon
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-neutral-900">
            Add Yummy to your <span className="text-rose-500">home screen</span>
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            Three taps in Safari — follow the animation above.
          </p>

          {isStandalone && (
            <div className="mt-5 inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-full text-sm font-semibold">
              <CheckCircle2 size={16} /> Already installed
            </div>
          )}
        </div>

        {!isSafari && !isStandalone && (
          <div className="mt-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
            <Compass size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">
              This only works in <b>Safari</b>. Chrome, Instagram, or TikTok's browser on iPhone
              can't add apps to your home screen — open this page in Safari instead.
            </p>
          </div>
        )}

        <div className="mt-8 grid grid-cols-2 gap-3">
          <Feature icon={<Wifi size={18} />} title="Instant load" />
          <Feature icon={<Smartphone size={18} />} title="Full screen" />
          <Feature icon={<BellRing size={18} />} title="Order alerts" />
          <Feature icon={<ShieldCheck size={18} />} title="Safe & private" />
        </div>

        <div className="mt-8 bg-white rounded-3xl shadow-xl shadow-rose-100/50 border border-rose-100 overflow-hidden">
          <div className="bg-gradient-to-r from-rose-500 to-rose-400 text-white px-6 py-4">
            <h2 className="font-bold text-lg">3 easy steps</h2>
            <p className="text-xs text-white/80">Takes less than 10 seconds</p>
          </div>

          <div className="p-6 space-y-5">
            <Step
              n={1}
              active={step === 0}
              title="Tap the Share button"
              body={
                <span className="inline-flex items-center gap-2">
                  It's in the toolbar — <Share size={16} className="text-rose-500" /> the square
                  with an arrow.
                </span>
              }
            />
            <Step
              n={2}
              active={step === 1}
              title='Choose "Add to Home Screen"'
              body={
                <span className="inline-flex items-center gap-2">
                  Scroll down and tap <SquarePlus size={16} className="text-rose-500" />.
                </span>
              }
            />
            <Step
              n={3}
              active={step === 2}
              title='Tap "Add"'
              body="Confirm the name — the Yummy icon appears right on your home screen."
            />
          </div>
        </div>

        <div className="mt-6 bg-white rounded-2xl border border-rose-100 p-5 text-center">
          <p className="text-xs text-neutral-400">Tip</p>
          <p className="text-sm font-semibold mt-1 text-neutral-700">
            Open Yummy from the home screen icon for a full-screen experience, no browser bars.
          </p>
        </div>

        <Link
          to="/android"
          className="mt-6 flex items-center justify-center gap-2 text-sm text-rose-500 font-semibold"
        >
          Using Android? <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
}

function Feature({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="bg-white rounded-2xl p-3 border border-rose-100 flex items-center gap-2 shadow-sm">
      <div className="text-rose-500">{icon}</div>
      <span className="text-sm font-semibold text-neutral-700">{title}</span>
    </div>
  );
}

function Step({
  n,
  title,
  body,
  active,
}: {
  n: number;
  title: string;
  body: React.ReactNode;
  active?: boolean;
}) {
  return (
    <div className="flex gap-4">
      <div
        className={`w-9 h-9 rounded-full font-black flex items-center justify-center shrink-0 shadow transition-colors ${
          active
            ? "bg-gradient-to-br from-rose-500 to-rose-400 text-white"
            : "bg-rose-50 text-rose-300"
        }`}
      >
        {n}
      </div>
      <div>
        <h3 className="font-bold text-sm text-neutral-900">{title}</h3>
        <div className="text-sm text-neutral-500 mt-1">{body}</div>
      </div>
    </div>
  );
}
