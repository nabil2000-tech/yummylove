const LOCAL_IMAGE_PREFIX = "/api/public/img/";

// ---------------------------------------------------------------------------
// PROXY FALLBACK / KILL-SWITCH
// Every URL this module produces points at `LOCAL_IMAGE_PREFIX`, a *backend*
// route that isn't part of this file. If that route is missing, erroring,
// or was never deployed, every single image in the app 404s at once — on
// every device, for every link/size/format — which matches "all images
// used to work and now nothing loads" exactly. This file can't fix a route
// it can't see, but it CAN fail over to hitting Supabase Storage's public
// URL directly, which needs no backend route at all.
//
// Set VITE_SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) in your env and, if
// your bucket isn't "product-images", update STORAGE_BUCKET below.
// ---------------------------------------------------------------------------
function readEnv(key: string): string {
  try {
    // Vite
    // @ts-ignore
    const viteEnv = typeof import.meta !== "undefined" ? (import.meta as any).env : undefined;
    if (viteEnv && viteEnv[key]) return String(viteEnv[key]);
  } catch {
    /* not in a Vite/ESM context */
  }
  try {
    if (typeof process !== "undefined" && (process as any).env && (process as any).env[key]) {
      return String((process as any).env[key]);
    }
  } catch {
    /* not in a Node context */
  }
  return "";
}

const SUPABASE_URL = readEnv("VITE_SUPABASE_URL") || readEnv("NEXT_PUBLIC_SUPABASE_URL");
const STORAGE_BUCKET = "product-images";

/** Direct Supabase Storage public URL for a raw storage path — bypasses
 * the `/api/public/img/` proxy entirely. Works as long as the bucket is
 * public, with zero dependency on any backend route. */
function directStorageUrl(path: string): string {
  if (!SUPABASE_URL || !path) return "";
  const base = SUPABASE_URL.replace(/\/+$/, "");
  const clean = path.replace(/^\/+/, "");
  return `${base}/storage/v1/object/public/${STORAGE_BUCKET}/${encodeURI(clean)}`;
}

/**
 * Flip to `false` to stop routing images through `/api/public/img/` and go
 * straight to Supabase Storage instead. This is the fastest possible fix
 * if the proxy route is the thing that's broken: no redeploy of the route
 * needed, images come back immediately. Flip back once the proxy route is
 * confirmed working (it's what gives you on-the-fly resizing/AVIF/WebP —
 * direct storage URLs always serve the original file as-is).
 */
export const IMAGE_PROXY_ENABLED = true;

type ImageFormat = "avif" | "webp" | "jpeg" | "png";

type ImageOptions = {
  width?: number;
  quality?: number;
  format?: ImageFormat;
};

// ---------------------------------------------------------------------------
// CACHES
// Plain object maps: fastest string-keyed lookup in V8, no Map overhead.
// Eviction is FIFO (oldest-first) rather than a full wipe, so a cache that's
// hit its limit doesn't suddenly cache-miss on everything at once — under
// steady traffic this keeps the hit rate high instead of sawtoothing.
// ---------------------------------------------------------------------------
const urlCache: Record<string, string> = {};
const urlCacheOrder: string[] = [];
const srcSetCache: Record<string, string> = {};
const srcSetCacheOrder: string[] = [];
const CACHE_LIMIT = 2000;

function cacheSet(store: Record<string, string>, order: string[], key: string, value: string) {
  const isNewKey = !(key in store);
  if (isNewKey && order.length >= CACHE_LIMIT) {
    // Evict the oldest ~10% in one pass instead of one-at-a-time, so this
    // doesn't turn into an O(n) operation on every single insert once full.
    const evictCount = Math.ceil(CACHE_LIMIT * 0.1);
    for (let i = 0; i < evictCount; i++) {
      const oldest = order.shift();
      if (oldest !== undefined) delete store[oldest];
    }
  }
  store[key] = value;
  if (isNewKey) order.push(key);
}

/**
 * Validates if an image should bypass any resizing/proxying entirely.
 * Vector (SVG), inline data URIs, and local blob previews should NEVER be
 * touched — resizing params are meaningless for them and can corrupt or
 * break the preview.
 */
function isUnoptimizable(url: string): boolean {
  return /^(data|blob):/i.test(url) || /\.svg($|\?|#)/i.test(url);
}

/** True if a string is already a fully-qualified URL (has a scheme) or is
 * already routed through our own proxy. Both cases must be returned as-is —
 * re-prefixing an already-proxied or already-absolute URL is exactly what
 * produces the "blank/broken image" bug (a mangled path like
 * `/api/public/img/https%3A%2F%2F...`) when a value gets passed through
 * `imageProxyPath` twice, e.g. once at upload time and again when read back
 * from a cache or an older stored value. */
function isAlreadyResolved(path: string): boolean {
  return (
    /^([a-z][a-z0-9+.-]*:)?\/\//i.test(path) ||
    path.startsWith(LOCAL_IMAGE_PREFIX) ||
    path.startsWith("data:") ||
    path.startsWith("blob:")
  );
}

/**
 * Safely encodes a storage path into our image proxy's URL — idempotent, so
 * calling it twice on the same value (already-proxied URL, or a full
 * external URL) is a harmless no-op instead of producing a broken path.
 */
export function imageProxyPath(path: string): string {
  if (!path) return IMAGE_PROXY_ENABLED ? LOCAL_IMAGE_PREFIX : "";
  const trimmed = path.trim();
  if (!trimmed) return IMAGE_PROXY_ENABLED ? LOCAL_IMAGE_PREFIX : "";
  if (isAlreadyResolved(trimmed)) return trimmed;

  const clean = trimmed.replace(/^\/+/, "");

  if (!IMAGE_PROXY_ENABLED) {
    const direct = directStorageUrl(clean);
    if (direct) return direct;
    // No Supabase URL configured either — fall through to the proxy path
    // as a last resort rather than returning an empty src.
  }

  return `${LOCAL_IMAGE_PREFIX}${encodeURI(clean)}`;
}

export function storagePublicUrlFromPath(path: string): string {
  return imageProxyPath(path);
}

/**
 * Builds an optimized CDN URL by string concatenation (no `new URL()`
 * parsing overhead), safe for any input URL/format/size and cached so
 * repeated calls with the same arguments (e.g. re-renders) are free.
 */
export function optimizeImageUrl(
  url: string | null | undefined,
  options: ImageOptions = {},
): string {
  if (!url) return "";
  const cleanUrl = url.trim();
  if (!cleanUrl || isUnoptimizable(cleanUrl)) return cleanUrl;

  const { width, quality, format } = options;
  if (!width && !quality && !format) return cleanUrl;

  const cacheKey = `${cleanUrl}|${width || ""}|${quality || ""}|${format || ""}`;
  if (urlCache[cacheKey]) return urlCache[cacheKey];

  const separator = cleanUrl.includes("?") ? "&" : "?";
  let params = "";

  if (width) params += `w=${Math.max(1, Math.min(width, 4000))}`;
  if (quality) params += `${params ? "&" : ""}q=${Math.max(1, Math.min(quality, 100))}`;
  if (format) params += `${params ? "&" : ""}fm=${format}`;

  const result = params ? `${cleanUrl}${separator}${params}` : cleanUrl;
  cacheSet(urlCache, urlCacheOrder, cacheKey, result);
  return result;
}

/** Rounds a requested width up to the nearest device-pixel-ratio-aware
 * bucket and caps it — avoids fetching a 3x-scaled image on a 1x display,
 * and avoids requesting an oddly-specific width that can't be cache-shared
 * across users (e.g. 1 request at w=387 vs everyone sharing w=400). */
export function getDprAwareWidth(
  cssWidth: number,
  dpr: number = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
): number {
  const raw = cssWidth * Math.min(dpr, 3); // cap DPR contribution; 3x is already indistinguishable to the eye at normal viewing distance
  const buckets = [
    16, 32, 64, 128, 256, 320, 384, 480, 640, 768, 960, 1080, 1280, 1440, 1920, 2560, 3200, 4000,
  ];
  return buckets.find((b) => b >= raw) ?? 4000;
}

/**
 * Builds a responsive srcset across common breakpoints. Any input format
 * (jpeg/png/gif/bmp/heic/etc — anything the CDN can decode) is accepted;
 * only the *output* format is constrained to modern, broadly-supported
 * targets so the browser always gets something it can decode instantly.
 */
export function responsiveImageSet(
  url: string | null | undefined,
  widths = [320, 640, 960, 1280, 1920, 2560],
  format: ImageFormat = "webp",
  quality = 80,
): string | undefined {
  if (!url) return undefined;
  if (isUnoptimizable(url)) return undefined;

  const cacheKey = `${url}|${widths.join(",")}|${format}|${quality}`;
  if (srcSetCache[cacheKey]) return srcSetCache[cacheKey];

  const result = widths
    .map((w) => `${optimizeImageUrl(url, { width: w, quality, format })} ${w}w`)
    .join(", ");

  cacheSet(srcSetCache, srcSetCacheOrder, cacheKey, result);
  return result;
}

/**
 * Full `<picture>` source set: AVIF first (smallest bytes for the same
 * visual quality), WebP as the broadly-supported middle tier, and a plain
 * JPEG as the fallback nothing can fail to decode. Letting the browser
 * pick from `<picture>` is faster than JS-side feature sniffing because it
 * needs zero round-trips or main-thread work before the request fires.
 */
export function buildPictureSources(
  url: string | null | undefined,
  widths = [320, 640, 960, 1280, 1920, 2560],
  sizes = "100vw",
) {
  return {
    avif: responsiveImageSet(url, widths, "avif", 70),
    webp: responsiveImageSet(url, widths, "webp", 80),
    fallback: optimizeImageUrl(url, {
      width: widths[widths.length - 1],
      quality: 85,
      format: "jpeg",
    }),
    sizes,
  };
}

/**
 * A tiny (~16px-wide, heavily-compressed) placeholder URL for the SAME
 * image. Paint this immediately (blurred, via CSS) while the full-size
 * image streams in behind it — the perceived load time drops to whatever
 * it takes to fetch a couple hundred bytes, which is normally well under
 * the frame budget for a single paint. This is what actually gets a photo
 * feeling "instant" rather than any one clever cache trick.
 */
export function getPlaceholder(url: string | null | undefined): string {
  if (!url) return "";
  if (isUnoptimizable(url)) return url;
  return optimizeImageUrl(url, { width: 24, quality: 30, format: "webp" });
}

// ---------------------------------------------------------------------------
// FORMAT SUPPORT DETECTION
// Runs once per session, result is memoized in a shared promise so every
// caller awaits the same single check instead of re-probing the browser.
// ---------------------------------------------------------------------------
let formatSupportPromise: Promise<{ avif: boolean; webp: boolean }> | null = null;

function probeFormat(dataUri: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Image === "undefined") {
      resolve(false);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img.width > 0 && img.height > 0);
    img.onerror = () => resolve(false);
    img.src = dataUri;
  });
}

/** Detects AVIF/WebP decode support once, cached for the life of the page.
 * Useful when you want to request a single best format directly (e.g. for
 * a background-image or a non-`<picture>` context) instead of always
 * paying for a 3-source `<picture>` element. */
export function detectFormatSupport(): Promise<{ avif: boolean; webp: boolean }> {
  if (formatSupportPromise) return formatSupportPromise;
  formatSupportPromise = Promise.all([
    probeFormat(
      "data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAMAAAAABNjb2xybmNseAACAAIABoAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAAB9tZGF0EgAKCBgABogQEDQgMgkQAAAAB8dSLfI=",
    ),
    probeFormat("data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA"),
  ]).then(([avif, webp]) => ({ avif, webp }));
  return formatSupportPromise;
}

/** Resolves the single best format to request, given detected browser
 * support — falls back to `jpeg` (universally decodable) if detection
 * hasn't run yet or neither modern format is supported. */
export async function getBestFormat(): Promise<ImageFormat> {
  try {
    const support = await detectFormatSupport();
    if (support.avif) return "avif";
    if (support.webp) return "webp";
  } catch {
    // fall through to safest default
  }
  return "jpeg";
}

/**
 * Warms the browser's HTTP cache for an image before it's needed on screen
 * — call for hero/above-the-fold images as soon as the URL is known (e.g.
 * right after a query resolves) so by the time the `<img>` mounts, the
 * bytes may already be in flight or cached.
 */
export function preloadImage(url: string | null | undefined, options?: ImageOptions): void {
  if (!url || typeof window === "undefined") return;
  const finalUrl = options ? optimizeImageUrl(url, options) : url;
  if (!finalUrl) return;

  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "image";
  link.href = finalUrl;
  document.head.appendChild(link);
}

const TRANSPARENT_PIXEL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

type RetryStage = "" | "cachebust" | "stripped" | "direct" | "original";

/**
 * BULLETPROOF ERROR HANDLER:
 * If the proxied/optimized image fails, this cascades through recovery
 * steps before giving up and swapping to a 1x1 transparent pixel:
 *   1. Cache-bust the exact same URL (covers a flaky CDN edge / transient
 *      network blip rather than an actually-missing file).
 *   2. If the URL had transform params (?w=/&q=/&fm=), strip them and
 *      request the bare proxied path — covers the case where the proxy
 *      route exists but chokes specifically on resizing/format-conversion
 *      params, which looks like "no size or format ever renders."
 *   3. Try Supabase Storage's public URL directly, bypassing the proxy
 *      route entirely — covers the case where the proxy route itself is
 *      down, missing, or never deployed (looks like "nothing loads,
 *      anywhere, on any device").
 *   4. Fall back to a caller-supplied `originalUrl`, if given and not
 *      already tried.
 * A stage marker on the element itself guarantees this always terminates,
 * no matter how many times `onError` re-fires.
 */
export function handleImageError(
  event: React.SyntheticEvent<HTMLImageElement, Event> | { target: EventTarget | null },
  originalUrl?: string | null,
): void {
  const img = event.target as HTMLImageElement | null;
  if (!img) return;

  const stage = (img.dataset.retryStage as RetryStage) || "";
  const currentSrc = img.src.split("#")[0];
  const bare = currentSrc.split("?")[0];
  const hasParams = currentSrc.includes("?");

  const giveUp = () => {
    img.style.opacity = "0";
    img.src = TRANSPARENT_PIXEL;
  };

  if (stage === "") {
    img.dataset.retryStage = "cachebust";
    const sep = hasParams ? "&" : "?";
    img.src = `${currentSrc}${sep}_retry=${Date.now()}`;
    return;
  }

  if (stage === "cachebust" && hasParams) {
    img.dataset.retryStage = "stripped";
    img.src = bare;
    return;
  }

  if (stage !== "direct") {
    // Recover the underlying storage path from a proxied URL (strip the
    // proxy prefix and any query string) so we can try it straight
    // against Supabase Storage.
    const withoutProxy = bare.startsWith(LOCAL_IMAGE_PREFIX)
      ? bare.slice(LOCAL_IMAGE_PREFIX.length)
      : "";
    const direct = withoutProxy ? directStorageUrl(decodeURIComponent(withoutProxy)) : "";
    if (direct && direct !== bare) {
      img.dataset.retryStage = "direct";
      img.src = direct;
      return;
    }
  }

  if (stage !== "original" && originalUrl && bare !== originalUrl.split("?")[0]) {
    img.dataset.retryStage = "original";
    img.src = originalUrl;
    return;
  }

  giveUp();
}

/**
 * Sizes attribute helper for common responsive layouts.
 */
export function getSizesAttr(
  breakpoints: { minWidth: number; size: string }[],
  defaultSize = "100vw",
): string {
  return [...breakpoints]
    .sort((a, b) => b.minWidth - a.minWidth)
    .map((bp) => `(min-width: ${bp.minWidth}px) ${bp.size}`)
    .concat(defaultSize)
    .join(", ");
}
