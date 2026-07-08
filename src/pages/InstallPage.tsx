import { useState } from "react";
import { Apple, Smartphone, Monitor, Download, CheckCircle } from "lucide-react";

import { useInstall } from "@/hooks/useInstall";

export default function InstallPage() {
  const { triggerInstall, isAvailable, isInstalled: installed } = useInstall();
  const [showSuccess, setShowSuccess] = useState(false);

  const ua = navigator.userAgent.toLowerCase();

  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const isDesktop = !isIOS && !isAndroid;

  const handleInstall = async () => {
    const result = await triggerInstall();

    if (result) {
      setShowSuccess(true);
      setTimeout(() => {
        window.location.href = "/";
      }, 2000);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-white via-slate-50 to-blue-50 px-6 py-16">
      {/* BACKGROUND */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-[-140px] left-1/2 -translate-x-1/2 w-[520px] h-[520px] bg-blue-400/20 blur-3xl rounded-full" />
        <div className="absolute bottom-[-140px] right-[-80px] w-[450px] h-[450px] bg-cyan-300/20 blur-3xl rounded-full" />
      </div>

      {/* SUCCESS */}
      {showSuccess && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[99999]">
          <div className="bg-white/90 backdrop-blur-xl border shadow-2xl p-10 rounded-3xl text-center">
            <CheckCircle size={52} className="mx-auto text-green-500" />
            <h2 className="text-2xl font-bold mt-4">Installed Successfully</h2>
            <p className="text-gray-500 mt-2">Redirecting…</p>
          </div>
        </div>
      )}

      {/* HERO */}
      <div className="relative text-center max-w-3xl mx-auto mb-14">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/70 backdrop-blur-md border shadow-sm mb-6">
          <Download size={16} />
          <span className="text-sm font-medium text-gray-700">Install Web App Experience</span>
        </div>

        <h1 className="text-5xl md:text-6xl font-black leading-tight tracking-tight">
          Install Your
          <span className="block bg-gradient-to-r from-blue-600 to-cyan-500 text-transparent bg-clip-text">
            Shopping App
          </span>
        </h1>

        <p className="text-gray-600 mt-5 text-lg">
          Works on Android, iOS, and Desktop with a native app experience
        </p>

        {installed && (
          <div className="mt-6 inline-flex items-center gap-2 bg-green-100 text-green-700 px-4 py-2 rounded-full">
            <CheckCircle size={16} />
            Already Installed
          </div>
        )}
      </div>

      {/* GRID (ALL DEVICES ALWAYS SHOWN) */}
      <div className="relative max-w-6xl mx-auto grid md:grid-cols-3 gap-8">
        {/* ANDROID */}
        <Card
          icon={<Smartphone />}
          title="Android"
          desc="Install via Chrome for best experience"
          available={isAvailable}
          onClick={handleInstall}
          actionText="Install App"
        />

        {/* DESKTOP */}
        <Card
          icon={<Monitor />}
          title="Desktop"
          desc="Install on Chrome or Edge as a desktop app"
          available={isAvailable}
          onClick={handleInstall}
          actionText="Install App"
        />

        {/* iOS */}
        <div className="bg-white/70 backdrop-blur-xl border border-white shadow-xl rounded-3xl p-8">
          <Apple size={44} className="text-gray-800" />

          <h2 className="text-xl font-bold mt-4">iPhone / iPad</h2>

          <p className="text-gray-600 text-sm mt-2">Apple requires manual installation</p>

          <div className="mt-6 text-sm text-gray-600 space-y-2">
            <p>1. Open Safari browser</p>
            <p>2. Tap Share button</p>
            <p>3. Select “Add to Home Screen”</p>
            <p>4. Confirm installation</p>
          </div>
        </div>
      </div>

      {/* FLOATING CTA */}
      {isAvailable && (
        <div className="fixed bottom-6 left-6 right-6 z-[9999]">
          <button
            onClick={handleInstall}
            className="w-full bg-gradient-to-r from-blue-600 to-cyan-500 text-white py-4 rounded-2xl shadow-2xl font-semibold flex items-center justify-center gap-2 hover:scale-[1.02] transition"
          >
            <Download size={18} />
            Install Now
          </button>
        </div>
      )}
    </div>
  );
}

/* PREMIUM CARD COMPONENT */
function Card({ icon, title, desc, onClick, available, actionText }: any) {
  return (
    <div className="group bg-white/70 backdrop-blur-xl border border-white shadow-xl rounded-3xl p-8 hover:shadow-2xl hover:-translate-y-1 transition-all duration-300">
      <div className="text-blue-600 group-hover:scale-110 transition">{icon}</div>

      <h2 className="text-xl font-bold mt-4">{title}</h2>

      <p className="text-gray-600 text-sm mt-2">{desc}</p>

      {available ? (
        <button
          onClick={onClick}
          className="mt-6 w-full bg-blue-600 text-white py-3 rounded-xl font-medium hover:bg-blue-700 transition"
        >
          {actionText}
        </button>
      ) : (
        <p className="text-sm text-gray-500 mt-4">Install available in supported browsers only</p>
      )}
    </div>
  );
}
