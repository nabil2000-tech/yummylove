import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { getPlaceholder, buildPictureSources } from "@/lib/images";

// --- SUB-COMPONENT: format/size-agnostic, hardware-accelerated image layer ---
// Every image — full viewer or thumbnail — goes through the shared image
// proxy helpers so it's served as a width-capped, modern-format (AVIF/WebP)
// file instead of whatever raw upload sits in storage. That, plus an
// instant blurred placeholder, is what actually gets a photo feeling like
// it loaded immediately rather than any single trick on its own.
function LuxuryImage({
  src,
  alt,
  priority,
  objectFit = "contain",
  variant = "full",
}: {
  src: string;
  alt: string;
  priority: "high" | "low" | "auto";
  objectFit?: "contain" | "cover";
  variant?: "full" | "thumb";
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(src ? "loading" : "error");
  const [attempt, setAttempt] = useState(0);

  // Reset state instantly when swiping to a new image
  useEffect(() => {
    setStatus(src ? "loading" : "error");
    setAttempt(0);
  }, [src]);

  const widths = variant === "thumb" ? [80, 160, 240] : [480, 768, 1024, 1440, 2000];
  const sizes = variant === "thumb" ? "80px" : "(min-width: 768px) 560px, 100vw";

  // A cache-busted variant of the src, used only after a failed load — lets
  // a retry actually hit the network instead of re-serving the same failed
  // response from cache.
  const retrySrc = useMemo(() => {
    if (!src) return src;
    return attempt > 0 ? `${src}${src.includes("?") ? "&" : "?"}_r=${attempt}` : src;
  }, [src, attempt]);

  const sources = useMemo(
    () => (retrySrc ? buildPictureSources(retrySrc, widths, sizes) : null),
    [retrySrc, sizes, widths],
  );
  const placeholder = useMemo(() => (src ? getPlaceholder(src) : ""), [src]);

  function handleError() {
    if (attempt < 2) {
      // Two silent, cache-busted retries before giving up — covers a flaky
      // connection or a cold CDN edge instead of treating either as a
      // truly missing file on the first hiccup.
      setAttempt((a) => a + 1);
    } else {
      setStatus("error");
    }
  }

  // Never render a blank box or the browser's broken-image icon — show a
  // clear "unavailable" tile instead, whether the file never had a URL or
  // every retry has now failed.
  if (!src || status === "error") {
    return (
      <div className="relative w-full h-full flex items-center justify-center bg-neutral-100">
        <ImageOff className="w-8 h-8 text-neutral-300" aria-hidden="true" />
        <span className="sr-only">Image unavailable</span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-neutral-100 overflow-hidden">
      {/* 1. ZERO-NETWORK PAINT: a tiny blurred stand-in shows instantly,
          well before the full-size image can possibly arrive. */}
      {status === "loading" && placeholder && (
        <img
          src={placeholder}
          alt=""
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full scale-105 blur-md ${
            objectFit === "contain" ? "object-contain" : "object-cover"
          }`}
        />
      )}
      {status === "loading" && !placeholder && (
        <div className="absolute inset-0 animate-pulse bg-neutral-200/60 z-0" />
      )}

      {/* 2. OPTIMIZED CDN IMAGE: AVIF first, WebP next, plain JPEG last —
          the browser requests whichever it can decode with zero JS work. */}
      <picture>
        {sources?.avif && <source srcSet={sources.avif} sizes={sizes} type="image/avif" />}
        {sources?.webp && <source srcSet={sources.webp} sizes={sizes} type="image/webp" />}
        <img
          src={sources?.fallback || retrySrc}
          alt={alt}
          onLoad={() => setStatus("loaded")}
          onError={handleError}
          loading={priority === "high" ? "eager" : "lazy"}
          fetchPriority={priority}
          decoding="async"
          className={`absolute inset-0 w-full h-full transition-all duration-500 ease-out will-change-[opacity,transform] z-10 ${
            objectFit === "contain" ? "object-contain" : "object-cover"
          } ${status === "loaded" ? "opacity-100 scale-100" : "opacity-0 scale-[1.02]"}`}
        />
      </picture>
    </div>
  );
}

// --- MAIN COMPONENT ---
interface ProductGalleryProps {
  images: string[];
  alt: string;
}

export default function ProductGallery({ images, alt }: ProductGalleryProps) {
  // Guard against null/empty entries sneaking into the array (a common
  // source of the "blank tile" bug) before it ever reaches rendering logic.
  const validImages = useMemo(
    () => (images || []).filter((s): s is string => !!s && s.trim().length > 0),
    [images],
  );

  const [idx, setIdx] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const isScrolling = useRef<boolean>(false);

  // If the image list shrinks (e.g. one got removed) and the current index
  // is no longer valid, snap back to the first image instead of showing
  // nothing.
  useEffect(() => {
    if (idx >= validImages.length) setIdx(0);
  }, [validImages.length, idx]);

  if (!validImages.length) {
    return (
      <div className="aspect-square bg-neutral-50 rounded-[28px] border border-neutral-200/50 flex items-center justify-center text-neutral-400 font-medium text-sm select-none shadow-inner">
        No preview available
      </div>
    );
  }

  function go(n: number) {
    const next = (n + validImages.length) % validImages.length;
    setIdx(next);

    const el = scrollerRef.current;
    if (el) {
      isScrolling.current = true;
      const child = el.children[next] as HTMLElement | undefined;
      child?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });

      // Unlock scroll listener after the CSS smooth scroll finishes
      setTimeout(() => {
        isScrolling.current = false;
      }, 450);
    }
  }

  return (
    <div className="w-full select-none antialiased text-neutral-900">
      {/* Primary Display Portal */}
      <div className="relative aspect-square bg-neutral-100 rounded-[28px] border border-neutral-200/40 overflow-hidden group shadow-sm">
        <div
          ref={scrollerRef}
          onScroll={(e) => {
            if (isScrolling.current) return;
            const el = e.currentTarget;
            const i = Math.round(el.scrollLeft / el.clientWidth);
            if (i !== idx && i >= 0 && i < validImages.length) setIdx(i);
          }}
          className="absolute inset-0 flex overflow-x-auto snap-x snap-mandatory scrollbar-none scroll-smooth overscroll-x-contain will-change-scroll"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {validImages.map((src, i) => {
            const isActive = i === idx;
            // The active image is eager/high priority. Adjacent ones are
            // lazy, but because they sit right next to the viewport, the
            // browser natively preloads them without any custom JS timers.
            const priority = isActive ? "high" : "low";

            return (
              <div
                key={i}
                className="w-full h-full shrink-0 snap-center flex items-center justify-center p-0 md:p-4"
              >
                <div className="w-full h-full relative rounded-[20px] overflow-hidden">
                  <LuxuryImage
                    src={src}
                    alt={`${alt} view ${i + 1}`}
                    priority={priority}
                    variant="full"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Navigation Arrows — always visible on touch devices (no hover
            state to reveal them on mobile), fading in on hover for mouse
            users so the desktop view stays clean. */}
        {validImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(idx - 1)}
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 bg-white/90 backdrop-blur-xl hover:bg-white text-neutral-800 rounded-full p-3 sm:p-3.5 shadow-[0_4px_14px_rgba(0,0,0,0.08)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-all duration-300 transform hover:scale-105 active:scale-95 border border-black/5 z-20 touch-manipulation"
              aria-label="Previous view"
            >
              <ChevronLeft className="w-5 h-5 stroke-[2]" />
            </button>

            <button
              type="button"
              onClick={() => go(idx + 1)}
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 bg-white/90 backdrop-blur-xl hover:bg-white text-neutral-800 rounded-full p-3 sm:p-3.5 shadow-[0_4px_14px_rgba(0,0,0,0.08)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-all duration-300 transform hover:scale-105 active:scale-95 border border-black/5 z-20 touch-manipulation"
              aria-label="Next view"
            >
              <ChevronRight className="w-5 h-5 stroke-[2]" />
            </button>

            {/* Mobile-only dot indicator — gives instant swipe feedback
                without needing to glance down at the thumbnail strip. */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 sm:hidden z-20">
              {validImages.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Go to image ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 shadow ${
                    i === idx ? "w-4 bg-white" : "w-1.5 bg-white/60"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Luxury Secondary Image Strip (Thumbnails) */}
      {validImages.length > 1 && (
        <div className="mt-4 flex gap-3 overflow-x-auto scrollbar-none pb-2 px-1">
          {validImages.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => go(i)}
              aria-label={`View image ${i + 1}`}
              className={`shrink-0 w-20 h-20 rounded-[16px] overflow-hidden bg-neutral-100 p-1 border transition-all duration-300 ease-out transform outline-none will-change-transform touch-manipulation ${
                i === idx
                  ? "border-neutral-900 ring-[3px] ring-neutral-900/10 scale-100 shadow-md"
                  : "border-transparent hover:border-neutral-300 opacity-60 hover:opacity-100 scale-95 hover:scale-100"
              }`}
            >
              <div className="w-full h-full rounded-[12px] overflow-hidden flex items-center justify-center bg-white">
                <LuxuryImage
                  src={src}
                  alt={`Thumbnail ${i + 1}`}
                  priority="low" // Thumbnails always load in the background
                  objectFit="cover" // Forces weirdly sized images to act as perfect square thumbnails
                  variant="thumb"
                />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
