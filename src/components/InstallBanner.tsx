import React, { useEffect, useState } from "react";
import { X, Download, Share, Smartphone } from "lucide-react";

export default function InstallBanner() {
  const [showBanner, setShowBanner] = useState(false);
  const [showIOSModal, setShowIOSModal] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const userAgent = navigator.userAgent;

    const ios = /iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream;

    setIsIOS(ios);

    const isInstalled =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;

    if (isInstalled) return;

    const dismissedAt = localStorage.getItem("install-banner-dismissed");

    if (dismissedAt) {
      const threeDays = 3 * 24 * 60 * 60 * 1000;

      if (Date.now() - Number(dismissedAt) < threeDays) {
        return;
      }
    }

    if (ios) {
      setShowBanner(true);
    }

    const beforeInstallPromptHandler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowBanner(true);
    };

    const appInstalledHandler = () => {
      setShowBanner(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", beforeInstallPromptHandler);

    window.addEventListener("appinstalled", appInstalledHandler);

    return () => {
      window.removeEventListener("beforeinstallprompt", beforeInstallPromptHandler);

      window.removeEventListener("appinstalled", appInstalledHandler);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();

    const result = await deferredPrompt.userChoice;

    if (result.outcome === "accepted") {
      setShowBanner(false);
    }

    setDeferredPrompt(null);
  };

  const dismissBanner = () => {
    localStorage.setItem("install-banner-dismissed", Date.now().toString());

    setShowBanner(false);
  };

  if (!showBanner) return null;

  return (
    <>
      {/* Banner */}
      <div className="sticky top-0 z-[9999] bg-pink-600 text-white border-b border-pink-500 shadow-2xl backdrop-blur-lg animate-in slide-in-from-top duration-500">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {/* Circular Logo */}
            <div className="w-12 h-12 rounded-full bg-white shadow-lg overflow-hidden flex items-center justify-center flex-shrink-0">
              <img src="/logo.png" alt="Yummy Products" className="w-full h-full object-cover" />
            </div>

            <div>
              <h3 className="font-bold text-sm">Install Yummy Products</h3>

              <p className="text-xs text-white/90 leading-tight">
                {isIOS
                  ? "Tap Install and follow the iPhone steps."
                  : "Install the app for faster loading, notifications, and a full-screen experience."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isIOS ? (
              <button
                onClick={() => setShowIOSModal(true)}
                className="bg-white text-pink-600 px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 shadow-lg hover:scale-105 transition"
              >
                <Share size={15} />
                Install
              </button>
            ) : (
              deferredPrompt && (
                <button
                  onClick={handleInstall}
                  className="bg-white text-pink-600 px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 shadow-lg hover:scale-105 transition"
                >
                  <Download size={15} />
                  Install
                </button>
              )
            )}

            <button onClick={dismissBanner} className="text-white/70 hover:text-white transition">
              <X size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* iOS Instructions Modal */}
      {showIOSModal && (
        <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl">
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-pink-100 flex items-center justify-center">
                <Smartphone size={30} className="text-pink-600" />
              </div>
            </div>

            <h2 className="text-xl font-bold text-center mb-4">Install Yummy Products</h2>

            <div className="space-y-3 text-sm text-gray-700">
              <p>1️⃣ Tap the Safari Share button ⬆️</p>
              <p>2️⃣ Scroll down in the menu</p>
              <p>3️⃣ Tap "Add to Home Screen"</p>
              <p>4️⃣ Tap "Add"</p>
            </div>

            <button
              onClick={() => setShowIOSModal(false)}
              className="mt-6 w-full bg-pink-600 text-white py-3 rounded-xl font-semibold hover:opacity-90 transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
