import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  Pencil,
  Trash2,
  Plus,
  Upload,
  Copy,
  Archive,
  ArchiveRestore,
  X,
  Search,
  PackageSearch,
  RefreshCw,
  ImageOff,
  Loader2,
} from "lucide-react";
import { supabase, type Product, type Category } from "@/lib/supabase";
import { imageProxyPath } from "@/lib/images";
import { compressImage } from "@/lib/compress-image";
import { cn } from "@/lib/utils";

/** Debounces a fast-changing value (keystrokes) so dependent work — here,
 * the products query — only fires once the person pauses typing. On mobile
 * this is the difference between one network round-trip and one per
 * keystroke, which is what makes a search box feel laggy on a slow
 * connection. */
function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

/** Runs async jobs with a concurrency cap instead of one at a time (too
 * slow on mobile networks) or all at once (can overwhelm slow connections
 * and storage). A handful of images upload in parallel while the rest
 * queue, which keeps multi-image uploads fast without flooding the
 * network. */
async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function runNext(): Promise<void> {
    const i = next++;
    if (i >= items.length) return;
    results[i] = await worker(items[i], i);
    return runNext();
  }
  const runners = Array.from({ length: Math.min(limit, items.length) }, () => runNext());
  await Promise.all(runners);
  return results;
}

/** True if a file looks like an image we can actually work with — checked
 * by MIME type first, then falling back to the file extension, because
 * some mobile browsers (notably iOS Safari for HEIC/HEIF photos) hand back
 * an empty or generic `type` for perfectly valid images. This is what lets
 * "accept every format" hold up in practice instead of only in theory. */
function looksLikeImage(file: File): boolean {
  if (file.type && file.type.startsWith("image/")) return true;
  return /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif|svg|tiff?)$/i.test(file.name || "");
}

/** Soft ceiling so a single mistaken multi-GB video pick doesn't hang the
 * upload — real photos, even uncompressed RAW-ish camera shots, land well
 * under this. */
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024; // 40MB

/** Formats every mainstream browser can decode straight out of an <img>
 * tag. Anything outside this list — most commonly HEIC/HEIF straight off
 * an iPhone camera, or TIFF — will upload "successfully" but then render
 * as a broken image on every device that isn't the exact one that took
 * the photo, which is the classic "worked on my phone, blank on yours"
 * bug. */
function isBrowserRenderableFormat(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  if (type) {
    return /^image\/(jpe?g|png|gif|webp|avif|bmp|svg\+xml|x-icon)$/.test(type);
  }
  // No MIME type (common on mobile) — fall back to extension.
  return /\.(jpe?g|png|gif|webp|avif|bmp|svg|ico)$/i.test(file.name || "");
}

function isHeicLike(file: File): boolean {
  return /image\/hei[cf]/i.test(file.type || "") || /\.hei[cf]$/i.test(file.name || "");
}

/** Converts a file into something every browser can actually display
 * before it ever reaches storage. HEIC/HEIF (the default format iPhones
 * save photos in) is decoded to JPEG via `heic2any`, loaded lazily so
 * desktop/Android uploads never pay for it. Anything else that isn't a
 * browser-safe format (e.g. TIFF) is rejected up front with a clear
 * message rather than silently uploading a file that will never render.
 * This is the step that makes "any format, any phone" actually true,
 * instead of only true for the phone that took the photo. */
async function toBrowserSafeFile(file: File): Promise<File> {
  if (isBrowserRenderableFormat(file)) return file;

  if (isHeicLike(file)) {
    try {
      // @ts-ignore - optional dependency, loaded lazily so it's never
      // required on platforms/uploads that don't need it.
      const heic2any = (await import("heic2any")).default;
      const result = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
      const blob = Array.isArray(result) ? result[0] : result;
      const newName = (file.name || "image").replace(/\.hei[cf]$/i, "") + ".jpg";
      return new File([blob], newName, { type: "image/jpeg" });
    } catch (err) {
      console.error(`HEIC conversion failed for "${file.name}"`, err);
      throw new Error(
        `"${file.name}" is an iPhone HEIC photo that couldn't be converted. Make sure the "heic2any" package is installed, or convert it to JPG before uploading.`,
      );
    }
  }

  throw new Error(
    `"${file.name}" is a format browsers can't display directly. Please convert it to JPG or PNG first.`,
  );
}

const empty: Partial<Product> = {
  product_name: "",
  price_before: 0,
  price_after: 0,
  category: "",
  subcategory: "",
  description: "",
  image_url: "",
  images: [],
  categories: [],
  is_archived: false,
  is_limited: false,
  stock_qty: null,
  recommended_ids: [],
};

const BUCKET = "product-images";

/** Best-effort reversal of imageProxyPath(): given a public/proxied image
 * URL, recover the underlying storage object path so we can actually
 * delete the file from Supabase Storage instead of only dropping it from
 * the product's `images` array. Falls back to the last URL segment if the
 * `product-images/` marker isn't present in the proxied URL. */
function extractStoragePath(url: string): string | null {
  if (!url) return null;
  try {
    const clean = url.split("?")[0];
    const marker = `${BUCKET}/`;
    const idx = clean.indexOf(marker);
    if (idx !== -1) return decodeURIComponent(clean.slice(idx + marker.length));
    const parts = clean.split("/").filter(Boolean);
    return parts.length ? decodeURIComponent(parts[parts.length - 1]) : null;
  } catch {
    return null;
  }
}

/** Deletes the underlying object from Supabase Storage. Non-throwing by
 * design — a failed cleanup should never block the UI from reflecting the
 * user's removal, so failures are logged, not surfaced as blocking errors. */
async function deleteFromStorage(url: string) {
  const path = extractStoragePath(url);
  if (!path) return;
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.warn("Storage cleanup failed for", path, error.message);
}

/** Locks background scrolling while a modal is open, and restores the exact
 * scroll position on close. Without this, the page behind a "fixed" modal
 * can still scroll on mobile, which is what makes a modal feel cut off or
 * makes buttons inside it seem unreachable without scrolling. */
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

/** Renders a product image that never shows the browser's ugly broken-image
 * icon or an unexplained blank box. While the image is loading it shows a
 * soft pulsing placeholder; if the URL 404s, has expired, or the file was
 * removed from storage, it swaps to a clear "image unavailable" tile
 * instead of leaving a mystery blank space — and offers one automatic
 * retry (with a cache-busting param) in case the failure was a transient
 * network blip rather than a truly missing file. */
function ImageWithFallback({
  src,
  alt = "",
  className,
  iconClassName,
}: {
  src: string | null | undefined;
  alt?: string;
  className?: string;
  iconClassName?: string;
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(src ? "loading" : "error");
  const [retried, setRetried] = useState(false);
  const [resolvedSrc, setResolvedSrc] = useState(src || "");

  useEffect(() => {
    setResolvedSrc(src || "");
    setStatus(src ? "loading" : "error");
    setRetried(false);
  }, [src]);

  if (!src || status === "error") {
    return (
      <div
        className={cn("flex items-center justify-center bg-slate-100 text-slate-300", className)}
        title={src ? "Image unavailable" : "No image"}
      >
        <ImageOff className={cn("w-4 h-4", iconClassName)} />
      </div>
    );
  }

  return (
    <div className={cn("relative overflow-hidden bg-slate-100", className)}>
      {status === "loading" && (
        <div className="absolute inset-0 animate-pulse bg-slate-200" aria-hidden="true" />
      )}
      <img
        src={resolvedSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={cn(
          "w-full h-full object-cover transition-opacity duration-200",
          status === "loaded" ? "opacity-100" : "opacity-0",
        )}
        onLoad={() => setStatus("loaded")}
        onError={() => {
          if (!retried) {
            // One silent retry with a cache-busting query param: covers the
            // common case of a flaky mobile connection or a stale CDN edge
            // rather than an actually-deleted file.
            setRetried(true);
            setResolvedSrc(`${src}${src.includes("?") ? "&" : "?"}retry=${Date.now()}`);
            return;
          }
          setStatus("error");
        }}
      />
    </div>
  );
}

export default function AdminProducts() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [uploading, setUploading] = useState(false);
  const [trackStock, setTrackStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const LOW_STOCK_THRESHOLD = 5;

  const { data: allCats = [] } = useQuery({
    queryKey: ["all-cats"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*").order("name");
      return (data || []) as Category[];
    },
    staleTime: 60_000,
  });

  const debouncedSearch = useDebouncedValue(search, 350);

  const {
    data: products = [],
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ["admin-products", debouncedSearch, showArchived, stockFilter],
    queryFn: async () => {
      let q = supabase
        .from("all_products")
        .select("*")
        .order("id", { ascending: false })
        .limit(500);
      if (debouncedSearch) q = q.ilike("product_name", `%${debouncedSearch}%`);
      const { data } = await q;
      let list = (data || []) as Product[];
      if (!showArchived) list = list.filter((p) => !p.is_archived);
      if (stockFilter === "low")
        list = list.filter(
          (p) => p.stock_qty != null && p.stock_qty > 0 && p.stock_qty <= LOW_STOCK_THRESHOLD,
        );
      else if (stockFilter === "out")
        list = list.filter((p) => p.stock_qty != null && p.stock_qty <= 0);
      return list;
    },
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });

  // Separate lightweight query used only to power the stock-alert counters
  // in the toolbar so the numbers reflect the whole catalog regardless of
  // the currently active search or filter.
  const { data: stockCounts } = useQuery({
    queryKey: ["admin-products-stock-counts"],
    queryFn: async () => {
      const { data } = await supabase
        .from("all_products")
        .select("stock_qty,is_archived")
        .not("stock_qty", "is", null);
      const rows = (data || []) as { stock_qty: number | null; is_archived: boolean | null }[];
      const live = rows.filter((r) => !r.is_archived);
      return {
        low: live.filter((r) => (r.stock_qty ?? 0) > 0 && (r.stock_qty ?? 0) <= LOW_STOCK_THRESHOLD)
          .length,
        out: live.filter((r) => (r.stock_qty ?? 0) <= 0).length,
      };
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  function invalidateAll() {
    qc.invalidateQueries({ queryKey: ["admin-products"] });
    qc.invalidateQueries({ queryKey: ["admin-products-stock-counts"] });
    qc.invalidateQueries({ queryKey: ["products"] });
    qc.invalidateQueries({ queryKey: ["featured"] });
    qc.invalidateQueries({ queryKey: ["product"] });
  }

  function openEdit(p: Partial<Product> | null) {
    if (p) {
      setEditing({
        ...p,
        images: p.images && p.images.length ? p.images : p.image_url ? [p.image_url] : [],
      });
      setTrackStock(p.stock_qty != null);
    } else {
      setEditing({ ...empty });
      setTrackStock(false);
    }
  }

  async function save() {
    if (!editing) return;
    if (!editing.product_name?.trim()) {
      toast.error("Give the product a name first");
      return;
    }
    setSaving(true);
    try {
      const payload: any = { ...editing };
      delete payload.created_at;
      if (Array.isArray(payload.categories)) {
        payload.categories = payload.categories
          .filter((x: string) => x && x.trim())
          .map((x: string) => x.trim());
      }
      if (Array.isArray(payload.images)) {
        payload.images = payload.images.filter(Boolean);
        if (!payload.image_url && payload.images[0]) payload.image_url = payload.images[0];
      }
      if (!trackStock) payload.stock_qty = null;

      const { id, ...rest } = payload;
      const { error } = id
        ? await supabase.from("all_products").update(rest).eq("id", id)
        : await supabase.from("all_products").insert(rest);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Saved");
      setEditing(null);
      invalidateAll();
    } catch (err: any) {
      toast.error(err?.message || "Couldn't save — check your connection and try again");
    } finally {
      setSaving(false);
    }
  }

  async function del(id: number) {
    if (!confirm("Delete this product? This can't be undone.")) return;
    const { error } = await supabase.from("all_products").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    invalidateAll();
  }

  async function duplicate(p: Product) {
    const { id, created_at, ...rest } = p as any;
    rest.product_name = `${p.product_name} (Copy)`;
    const { error } = await supabase.from("all_products").insert(rest);
    if (error) return toast.error(error.message);
    toast.success("Duplicated");
    invalidateAll();
  }

  async function toggleArchive(p: Product) {
    const { error } = await supabase
      .from("all_products")
      .update({ is_archived: !p.is_archived })
      .eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success(p.is_archived ? "Restored" : "Archived");
    invalidateAll();
  }

  /** Uploads one or more files to storage and appends the resulting URLs to
   * the product's image list. Each file is handled independently so one
   * bad file (wrong type, network hiccup) never kills the whole batch. */
  async function uploadOneFile(original: File): Promise<{ url?: string; error?: string }> {
    if (!looksLikeImage(original)) {
      return { error: `"${original.name}" isn't an image` };
    }
    if (original.size > MAX_UPLOAD_BYTES) {
      return { error: `"${original.name}" is too large (over 40MB)` };
    }

    // First, guarantee the file is in a format every browser can actually
    // paint to screen. This is what fixes HEIC photos (the iPhone default)
    // showing up on the phone that took them but nowhere else.
    let safeFile: File;
    try {
      safeFile = await toBrowserSafeFile(original);
    } catch (err: any) {
      return { error: err?.message || `"${original.name}" couldn't be processed` };
    }

    // Try to compress next (smaller file, faster upload, faster page loads
    // later). If compression fails for any reason — a corrupt file, an
    // edge-case the canvas pipeline chokes on — fall back to uploading the
    // (already browser-safe) file untouched rather than dropping it. A
    // slightly bigger upload beats a silently missing image every time.
    let fileToUpload: File | Blob = safeFile;
    let contentType = safeFile.type || "image/jpeg";
    try {
      const compressed = await compressImage(safeFile, { maxDim: 2000, quality: 0.86 });
      fileToUpload = compressed;
      contentType = compressed.type || contentType;
    } catch (err) {
      console.warn(`Compression skipped for "${safeFile.name}", uploading converted original`, err);
    }

    const safeName = (safeFile.name || "image").replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeName}`;
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, fileToUpload, { upsert: true, cacheControl: "31536000", contentType });
    if (error) return { error: `"${original.name}": ${error.message}` };
    return { url: imageProxyPath(path) };
  }

  /** Uploads one or more files to storage and appends the resulting URLs to
   * the product's image list. Files upload concurrently (a few at a time)
   * for real-world speed on multi-image picks, and each file is handled
   * independently so one bad file (wrong type, network hiccup) never kills
   * the rest of the batch. */
  async function upload(files: FileList) {
    if (!files.length) return;
    setUploading(true);
    try {
      const list = Array.from(files);
      const results = await runWithConcurrency(list, 3, uploadOneFile);

      const urls = results.filter((r): r is { url: string } => !!r.url).map((r) => r.url);
      const errors = results.filter((r) => r.error).map((r) => r.error as string);

      if (urls.length) {
        setEditing((e) => {
          const next = [...(e?.images || []), ...urls];
          return { ...e!, images: next, image_url: e?.image_url || next[0] || "" };
        });
        toast.success(`${urls.length} image${urls.length > 1 ? "s" : ""} uploaded`);
      }
      errors.forEach((msg) => toast.error(msg));
    } finally {
      setUploading(false);
    }
  }

  /** Removes an image from the product AND deletes the underlying object
   * from Supabase Storage — a real delete, not just a local array splice.
   * Local state updates immediately for a snappy UI; storage cleanup
   * happens right after and never blocks or reverts the removal. */
  async function removeImage(url: string) {
    setEditing((e) => {
      if (!e) return e;
      const images = (e.images || []).filter((u) => u !== url);
      return { ...e, images, image_url: e.image_url === url ? images[0] || "" : e.image_url };
    });
    await deleteFromStorage(url);
  }

  /** Clears every image from the product and deletes each one from storage. */
  async function removeAllImages() {
    let urls: string[] = [];
    setEditing((e) => {
      if (!e) return e;
      urls = e.images || [];
      return { ...e, images: [], image_url: "" };
    });
    await Promise.allSettled(urls.map((u) => deleteFromStorage(u)));
  }

  /** Uploads a replacement file into the same slot an existing image
   * occupies (preserving order and "cover" status), then deletes the old
   * object from storage once the new one is safely uploaded. */
  async function replaceImage(oldUrl: string, file: File) {
    if (!looksLikeImage(file)) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("That image is too large (over 40MB)");
      return;
    }
    try {
      let safeFile: File;
      try {
        safeFile = await toBrowserSafeFile(file);
      } catch (err: any) {
        toast.error(err?.message || `"${file.name}" couldn't be processed`);
        return;
      }

      let fileToUpload: File | Blob = safeFile;
      let contentType = safeFile.type || "image/jpeg";
      try {
        const compressed = await compressImage(safeFile, { maxDim: 2000, quality: 0.86 });
        fileToUpload = compressed;
        contentType = compressed.type || contentType;
      } catch (err) {
        console.warn(
          `Compression skipped for "${safeFile.name}", uploading converted original`,
          err,
        );
      }
      const safeName = (safeFile.name || "image").replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeName}`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, fileToUpload, { upsert: true, cacheControl: "31536000", contentType });
      if (error) {
        toast.error(error.message);
        return;
      }
      const newUrl = imageProxyPath(path);
      setEditing((e) => {
        if (!e) return e;
        const images = (e.images || []).map((u) => (u === oldUrl ? newUrl : u));
        return { ...e, images, image_url: e.image_url === oldUrl ? newUrl : e.image_url };
      });
      await deleteFromStorage(oldUrl);
      toast.success("Image replaced");
    } catch (err: any) {
      toast.error(err?.message || "Failed to replace image");
    }
  }

  function makePrimary(url: string) {
    setEditing((e) => (e ? { ...e, image_url: url } : e));
  }

  function toggleCat(name: string) {
    if (!editing) return;
    const list = new Set(editing.categories || []);
    if (list.has(name)) list.delete(name);
    else list.add(name);
    setEditing({ ...editing, categories: Array.from(list) });
  }

  return (
    <div className="pb-10 max-w-full overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col gap-3 mb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Products</h1>
          <p className="text-sm text-slate-500 inline-flex items-center gap-1.5">
            {products.length} shown
            {isFetching && !isLoading && <Loader2 className="w-3 h-3 animate-spin text-pink-400" />}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-sm text-slate-600 select-none">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-pink-600"
            />
            Show archived
          </label>

          <div className="relative flex-1 min-w-0 sm:flex-none">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products…"
              className="rounded-full border border-pink-200 bg-white pl-9 pr-4 py-2 text-sm w-full sm:w-56 focus:outline-none focus:ring-2 focus:ring-pink-300 focus:border-pink-400"
            />
          </div>

          <button
            onClick={() => openEdit(null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-pink-600 active:bg-pink-700 sm:hover:bg-pink-700 text-white text-sm font-medium px-4 py-2 shadow-sm shadow-pink-200"
          >
            <Plus className="w-4 h-4" /> New
          </button>
        </div>
      </div>

      {/* Stock filter chips — quick access to low-stock and out-of-stock items */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {[
          { id: "all" as const, label: "All", count: null },
          {
            id: "low" as const,
            label: "Low stock",
            count: stockCounts?.low ?? 0,
            tone: "amber" as const,
          },
          {
            id: "out" as const,
            label: "Out of stock",
            count: stockCounts?.out ?? 0,
            tone: "red" as const,
          },
        ].map((chip) => {
          const active = stockFilter === chip.id;
          const toneActive =
            chip.tone === "red"
              ? "bg-red-600 text-white border-red-600"
              : chip.tone === "amber"
                ? "bg-amber-500 text-white border-amber-500"
                : "bg-pink-600 text-white border-pink-600";
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStockFilter(chip.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? toneActive
                  : "bg-white border-pink-200 text-slate-600 active:bg-pink-50 sm:hover:bg-pink-50",
              )}
            >
              {chip.label}
              {chip.count != null && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                    active
                      ? "bg-white/20"
                      : chip.tone === "red"
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-700",
                  )}
                >
                  {chip.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="p-16 text-center text-sm text-slate-400">Loading products…</div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-pink-200 bg-pink-50/40 p-16 text-center">
          <PackageSearch className="w-8 h-8 text-pink-300" />
          <p className="text-sm font-medium text-slate-600">No products found</p>
          <p className="text-xs text-slate-400">Try a different search, or add a new product.</p>
        </div>
      ) : (
        <div className="bg-white border border-pink-100 rounded-2xl overflow-hidden shadow-sm">
          {/* DESKTOP TABLE — sm and up only, so mobile never needs to scroll a wide table */}
          <table className="w-full text-sm hidden md:table">
            <thead className="bg-pink-50/70 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="p-3 font-medium">Image</th>
                <th className="font-medium">Name</th>
                <th className="font-medium">Category</th>
                <th className="font-medium">Price</th>
                <th className="font-medium">Stock</th>
                <th className="font-medium">Flags</th>
                <th className="text-right pr-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pink-50">
              {products.map((p) => (
                <tr
                  key={p.id}
                  className={cn(
                    "transition-colors hover:bg-pink-50/30",
                    p.is_archived && "opacity-50",
                  )}
                >
                  <td className="p-2 pl-3">
                    <ImageWithFallback
                      src={p.image_url}
                      alt={p.product_name}
                      className="w-11 h-11 rounded-lg border border-slate-100"
                    />
                  </td>
                  <td className="p-2 font-medium text-slate-800">{p.product_name}</td>
                  <td className="p-2 text-slate-500">{p.subcategory || p.category}</td>
                  <td className="p-2 font-medium text-slate-700">
                    ${Number(p.price_after).toFixed(2)}
                  </td>
                  <td className="p-2 text-xs">
                    {p.stock_qty == null ? (
                      <span className="text-slate-400">∞</span>
                    ) : p.stock_qty <= 0 ? (
                      <span className="text-red-600 font-semibold">Out</span>
                    ) : (
                      <span className="text-slate-600">{p.stock_qty}</span>
                    )}
                  </td>
                  <td className="p-2 text-xs space-x-1">
                    {p.is_limited && (
                      <span className="bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full font-medium">
                        Limited
                      </span>
                    )}
                    {p.is_archived && (
                      <span className="bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-full font-medium">
                        Archived
                      </span>
                    )}
                  </td>
                  <td className="p-2 pr-3 text-right">
                    <div className="flex justify-end gap-1">
                      <IconBtn onClick={() => duplicate(p)} title="Duplicate">
                        <Copy className="w-4 h-4" />
                      </IconBtn>
                      <IconBtn
                        onClick={() => toggleArchive(p)}
                        title={p.is_archived ? "Restore" : "Archive"}
                      >
                        {p.is_archived ? (
                          <ArchiveRestore className="w-4 h-4" />
                        ) : (
                          <Archive className="w-4 h-4" />
                        )}
                      </IconBtn>
                      <IconBtn onClick={() => openEdit(p)} title="Edit">
                        <Pencil className="w-4 h-4" />
                      </IconBtn>
                      <IconBtn onClick={() => del(p.id)} title="Delete" danger>
                        <Trash2 className="w-4 h-4" />
                      </IconBtn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* MOBILE TABLE — one compact all-in-one card per product, every
              detail and every action visible without any horizontal scroll. */}
          <div className="md:hidden divide-y divide-pink-50">
            {products.map((p) => (
              <section
                key={p.id}
                className={cn(
                  "p-3 active:bg-pink-50/40",
                  p.is_archived ? "bg-slate-50 opacity-70" : "bg-white",
                )}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <ImageWithFallback
                    src={p.image_url}
                    alt={p.product_name}
                    className="h-14 w-14 flex-shrink-0 rounded-xl border border-slate-100 shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 text-sm leading-snug break-words">
                      {p.product_name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {p.subcategory || p.category || "—"}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-xs font-bold text-pink-600">
                        ${Number(p.price_after).toFixed(2)}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        · Stock:{" "}
                        {p.stock_qty == null ? (
                          <span className="text-slate-400">∞</span>
                        ) : p.stock_qty <= 0 ? (
                          <span className="text-red-600 font-semibold">Out</span>
                        ) : (
                          <span className="font-semibold">{p.stock_qty}</span>
                        )}
                      </span>
                      {p.is_limited && (
                        <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full font-medium">
                          Limited
                        </span>
                      )}
                      {p.is_archived && (
                        <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded-full font-medium">
                          Archived
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* All 4 actions visible, evenly split, always fit — grid keeps
                    them on one row on any phone width without side-scrolling. */}
                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  <button
                    onClick={() => openEdit(p)}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg bg-pink-600 text-white text-[11px] font-semibold active:bg-pink-700"
                    aria-label="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => duplicate(p)}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold active:bg-slate-200"
                    aria-label="Duplicate"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                  <button
                    onClick={() => toggleArchive(p)}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold active:bg-slate-200"
                    aria-label={p.is_archived ? "Restore" : "Archive"}
                  >
                    {p.is_archived ? (
                      <ArchiveRestore className="h-3.5 w-3.5" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" />
                    )}
                    {p.is_archived ? "Restore" : "Arch."}
                  </button>
                  <button
                    onClick={() => del(p.id)}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg bg-red-50 text-red-600 text-[11px] font-semibold active:bg-red-100"
                    aria-label="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Del
                  </button>
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* EDIT / CREATE MODAL */}
      {editing && (
        <EditModal
          editing={editing}
          setEditing={setEditing}
          onClose={() => !saving && setEditing(null)}
          onSave={save}
          saving={saving}
          uploading={uploading}
          upload={upload}
          removeImage={removeImage}
          removeAllImages={removeAllImages}
          replaceImage={replaceImage}
          makePrimary={makePrimary}
          toggleCat={toggleCat}
          allCats={allCats}
          trackStock={trackStock}
          setTrackStock={setTrackStock}
        />
      )}

      {/* shared input styles */}
      <style>{`
        .input {
          width: 100%;
          border-radius: 0.75rem;
          border: 1px solid rgb(251 207 232);
          padding: 0.5rem 0.75rem;
          font-size: 0.875rem;
          outline: none;
          transition: box-shadow 0.15s, border-color 0.15s;
        }
        .input:focus {
          border-color: rgb(244 114 182);
          box-shadow: 0 0 0 3px rgba(244, 114, 182, 0.15);
        }
      `}</style>
    </div>
  );
}

function EditModal({
  editing,
  setEditing,
  onClose,
  onSave,
  saving,
  uploading,
  upload,
  removeImage,
  removeAllImages,
  replaceImage,
  makePrimary,
  toggleCat,
  allCats,
  trackStock,
  setTrackStock,
}: {
  editing: Partial<Product>;
  setEditing: React.Dispatch<React.SetStateAction<Partial<Product> | null>>;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
  uploading: boolean;
  upload: (files: FileList) => void;
  removeImage: (url: string) => Promise<void>;
  removeAllImages: () => Promise<void>;
  replaceImage: (oldUrl: string, file: File) => Promise<void>;
  makePrimary: (url: string) => void;
  toggleCat: (name: string) => void;
  allCats: Category[];
  trackStock: boolean;
  setTrackStock: (v: boolean) => void;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  // Tracks which image URLs currently have a delete/replace in flight, so
  // each thumbnail can disable itself individually instead of freezing the
  // whole gallery — and so a double-tap can't fire the same delete twice.
  const [busyUrls, setBusyUrls] = useState<Set<string>>(new Set());
  const [removingAll, setRemovingAll] = useState(false);

  // Lock the page behind the modal so nothing can scroll out from under it.
  useBodyScrollLock(true);

  // Scroll to top ONLY on mount — not on every parent re-render (which
  // would happen on every keystroke because `onClose` is an inline prop),
  // otherwise typing in the description jumps the sheet back to the top.
  useEffect(() => {
    sheetRef.current?.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Escape-to-close listener kept in its own effect so it can safely track
  // the latest `onClose` without re-triggering the scroll-reset above.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function setBusy(url: string, busy: boolean) {
    setBusyUrls((prev) => {
      const next = new Set(prev);
      if (busy) next.add(url);
      else next.delete(url);
      return next;
    });
  }

  async function handleRemove(url: string) {
    if (busyUrls.has(url)) return;
    setBusy(url, true);
    try {
      await removeImage(url);
      toast.success("Image deleted");
    } catch (err: any) {
      toast.error(err?.message || "Couldn't delete that image");
    } finally {
      setBusy(url, false);
    }
  }

  async function handleReplace(url: string, file: File) {
    if (busyUrls.has(url)) return;
    setBusy(url, true);
    try {
      await replaceImage(url, file);
    } finally {
      setBusy(url, false);
    }
  }

  async function handleRemoveAll() {
    if (removingAll) return;
    if (!confirm("Remove and delete all images for this product?")) return;
    setRemovingAll(true);
    try {
      await removeAllImages();
      toast.success("All images removed");
    } finally {
      setRemovingAll(false);
    }
  }

  // Portal straight to <body> so the overlay is always positioned against
  // the real viewport — never clipped, offset, or requiring a scroll — no
  // matter what layout this component is mounted inside elsewhere.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4 [-webkit-tap-highlight-color:transparent]"
      style={{ height: "100dvh" }}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full sm:max-w-lg flex-col bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-y-auto overscroll-contain"
        style={{ maxHeight: "92dvh" }}
      >
        {/* Modal header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-pink-100 flex-shrink-0 sticky top-0 bg-white z-10">
          <h2 className="font-display font-bold text-lg text-slate-900">
            {editing.id ? "Edit product" : "New product"}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 active:bg-slate-200 sm:hover:bg-slate-100 sm:hover:text-slate-600"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 sm:px-6 py-4 space-y-4">
          <Field label="Name">
            <input
              placeholder="Product name"
              value={editing.product_name || ""}
              onChange={(e) => setEditing({ ...editing, product_name: e.target.value })}
              className="input"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Price before">
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={editing.price_before ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, price_before: parseFloat(e.target.value) || 0 })
                }
                className="input"
              />
            </Field>
            <Field label="Price after">
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={editing.price_after ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, price_after: parseFloat(e.target.value) || 0 })
                }
                className="input"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Main category">
              <input
                placeholder="e.g. Skincare"
                value={editing.category || ""}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Subcategory">
              <input
                placeholder="e.g. Serums"
                value={editing.subcategory || ""}
                onChange={(e) => setEditing({ ...editing, subcategory: e.target.value })}
                className="input"
              />
            </Field>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-600 mb-1.5">
              Also in categories (multi-select)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allCats.map((c) => {
                const active = (editing.categories || []).includes(c.name);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCat(c.name)}
                    className={cn(
                      "text-xs px-2.5 py-1 rounded-full border transition-colors",
                      active
                        ? "bg-pink-600 text-white border-pink-600"
                        : "border-pink-200 text-pink-700 active:bg-pink-100 sm:hover:bg-pink-50",
                    )}
                  >
                    {c.name}
                  </button>
                );
              })}
              {allCats.length === 0 && (
                <span className="text-xs text-slate-400">No categories yet</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <label className="flex items-center gap-2 text-sm text-slate-700 select-none">
              <input
                type="checkbox"
                checked={!!editing.is_limited}
                onChange={(e) => setEditing({ ...editing, is_limited: e.target.checked })}
                className="accent-pink-600"
              />
              Limited edition
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 select-none">
              <input
                type="checkbox"
                checked={!!editing.is_archived}
                onChange={(e) => setEditing({ ...editing, is_archived: e.target.checked })}
                className="accent-pink-600"
              />
              Archived (hidden from shop)
            </label>
          </div>

          <div className="rounded-xl border border-pink-100 bg-pink-50/40 p-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 select-none">
              <input
                type="checkbox"
                checked={trackStock}
                onChange={(e) => {
                  setTrackStock(e.target.checked);
                  setEditing({
                    ...editing,
                    stock_qty: e.target.checked ? (editing.stock_qty ?? 0) : null,
                  });
                }}
                className="accent-pink-600"
              />
              Track stock for this product
            </label>
            {trackStock && (
              <input
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Stock quantity"
                value={editing.stock_qty ?? 0}
                onChange={(e) =>
                  setEditing({ ...editing, stock_qty: parseInt(e.target.value || "0") })
                }
                className="input mt-2 w-full sm:w-40"
              />
            )}
            <div className="text-[11px] text-slate-500 mt-1.5">
              Leave off for unlimited. When tracked, stock decreases on each order.
            </div>
          </div>

          <Field label="Description">
            <textarea
              value={editing.description || ""}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              className="input min-h-24 resize-y"
            />
          </Field>

          <div className="rounded-xl border border-pink-100 p-3">
            <div className="text-sm font-semibold text-slate-700 mb-2">
              Images ({(editing.images || []).length})
            </div>
            {(editing.images || []).length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-3">
                {(editing.images || []).map((u) => (
                  <ImageTile
                    key={u}
                    url={u}
                    isCover={editing.image_url === u}
                    busy={busyUrls.has(u)}
                    onRemove={() => handleRemove(u)}
                    onReplace={(file) => handleReplace(u, file)}
                    onMakeCover={() => makePrimary(u)}
                  />
                ))}
              </div>
            )}
            <div className="flex gap-2 flex-wrap">
              <label
                className={cn(
                  "btn-outline text-sm py-2 cursor-pointer inline-flex items-center gap-2",
                  uploading && "opacity-60 pointer-events-none",
                )}
              >
                <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Upload (add more)"}
                <input
                  type="file"
                  accept="image/*,.heic,.heif"
                  multiple
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    if (e.target.files?.length) upload(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              {(editing.images || []).length > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveAll}
                  disabled={removingAll}
                  className="btn-outline text-sm py-2 text-red-600 border-red-300 active:bg-red-50 disabled:opacity-50"
                >
                  {removingAll ? "Removing…" : "Remove all"}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-1.5">
              Tap × to permanently delete an image. Use "Set cover" to choose the main image, or the
              ↻ icon to replace one in place.
            </div>
          </div>

          <RecommendedPicker editing={editing} setEditing={setEditing} />
        </div>

        {/* Sticky footer */}
        <div
          className="flex gap-2 justify-end px-5 sm:px-6 pt-4 border-t border-pink-100 flex-shrink-0 bg-white sticky bottom-0 rounded-b-none sm:rounded-b-2xl"
          style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <button onClick={onClose} className="btn-outline" disabled={saving}>
            Cancel
          </button>
          <button onClick={onSave} className="btn-pink" disabled={saving || uploading}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** One image thumbnail inside the edit modal, with a real, always-tappable
 * × delete (works on touch, not just hover), a "Set cover" toggle, and a
 * replace action that swaps the file in place. `busy` disables all actions
 * on this tile while its own delete/replace request is in flight, without
 * blocking interaction with the other thumbnails. */
function ImageTile({
  url,
  isCover,
  busy,
  onRemove,
  onReplace,
  onMakeCover,
}: {
  url: string;
  isCover: boolean;
  busy: boolean;
  onRemove: () => void;
  onReplace: (file: File) => void;
  onMakeCover: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className={cn("relative", busy && "opacity-50 pointer-events-none")}>
      <ImageWithFallback
        src={url}
        className={cn(
          "w-full h-20 rounded-lg border border-slate-100",
          isCover && "ring-2 ring-pink-500 ring-offset-1",
        )}
      />

      {/* Delete — always visible, not hover-gated, so it's reachable on touch */}
      <button
        type="button"
        onClick={onRemove}
        disabled={busy}
        className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full p-1 shadow active:bg-red-700 disabled:opacity-60"
        title="Delete image"
        aria-label="Delete image"
      >
        {busy ? <RefreshCw className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />}
      </button>

      {/* Replace — swaps this exact slot for a newly chosen file */}
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={busy}
        className="absolute -top-1.5 -left-1.5 bg-white text-slate-600 rounded-full p-1 shadow border border-slate-200 active:bg-slate-100 disabled:opacity-60"
        title="Replace image"
        aria-label="Replace image"
      >
        <RefreshCw className="w-3 h-3" />
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onReplace(file);
          e.target.value = "";
        }}
      />

      {isCover ? (
        <span className="absolute bottom-1 left-1 right-1 bg-pink-600 text-white text-[10px] px-1.5 py-0.5 rounded text-center font-medium">
          Cover
        </span>
      ) : (
        <button
          type="button"
          onClick={onMakeCover}
          disabled={busy}
          className="absolute bottom-1 left-1 right-1 bg-white/95 text-[10px] px-1.5 py-0.5 rounded border border-pink-200 active:bg-pink-50 disabled:opacity-60"
        >
          Set cover
        </button>
      )}
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      className={cn(
        "p-1.5 rounded-lg transition-colors",
        danger
          ? "text-red-500 active:bg-red-50 sm:hover:bg-red-50"
          : "text-slate-500 active:bg-pink-50 sm:hover:bg-pink-50 sm:hover:text-pink-700",
      )}
    >
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-xs font-semibold text-slate-600 mb-1.5">{label}</div>
      {children}
    </label>
  );
}

function RecommendedPicker({
  editing,
  setEditing,
}: {
  editing: Partial<Product>;
  setEditing: (p: Partial<Product>) => void;
}) {
  const [q, setQ] = useState("");
  const ids = (editing.recommended_ids || []) as number[];

  const { data: results = [] } = useQuery({
    queryKey: ["rec-search", q],
    enabled: q.length >= 1,
    queryFn: async () => {
      const { data } = await supabase
        .from("all_products")
        .select("id,product_name,image_url,price_after")
        .ilike("product_name", `%${q}%`)
        .limit(10);
      return (data || []) as any[];
    },
  });

  const { data: picked = [] } = useQuery({
    queryKey: ["rec-picked", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("all_products")
        .select("id,product_name,image_url,price_after")
        .in("id", ids);
      return (data || []) as any[];
    },
  });

  function toggle(id: number) {
    const set = new Set(ids);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    setEditing({ ...editing, recommended_ids: Array.from(set) });
  }

  return (
    <div className="rounded-xl border border-pink-100 p-3">
      <div className="text-sm font-semibold text-slate-700 mb-1">Recommended products</div>
      <div className="text-[11px] text-slate-500 mb-2">
        Shown as add-on suggestions when a customer adds this product to cart.
      </div>

      {picked.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {picked.map((p: any) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1 bg-pink-50 border border-pink-200 rounded-full pl-1 pr-2 py-0.5 text-xs"
            >
              <ImageWithFallback
                src={p.image_url}
                className="w-5 h-5 rounded-full flex-shrink-0"
                iconClassName="w-2.5 h-2.5"
              />
              {p.product_name}
              <button
                type="button"
                onClick={() => toggle(p.id)}
                className="ml-1 text-red-500 active:text-red-700"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search products to add…"
        className="input"
      />

      {q && (
        <ul className="mt-2 max-h-48 overflow-auto divide-y divide-pink-50 border border-pink-100 rounded-lg">
          {results
            .filter((r: any) => r.id !== editing.id)
            .map((r: any) => {
              const active = ids.includes(r.id);
              return (
                <li key={r.id} className="flex items-center gap-2 p-2">
                  <ImageWithFallback
                    src={r.image_url}
                    className="w-8 h-8 rounded-lg flex-shrink-0"
                    iconClassName="w-3.5 h-3.5"
                  />
                  <span className="flex-1 text-sm truncate">{r.product_name}</span>
                  <span className="text-xs text-pink-600">${Number(r.price_after).toFixed(2)}</span>
                  <button
                    type="button"
                    onClick={() => toggle(r.id)}
                    className={cn(
                      "text-xs px-2 py-1 rounded-full transition-colors",
                      active
                        ? "bg-pink-600 text-white"
                        : "border border-pink-300 text-pink-700 active:bg-pink-100",
                    )}
                  >
                    {active ? "Added" : "Add"}
                  </button>
                </li>
              );
            })}
          {results.length === 0 && <li className="p-2 text-xs text-slate-400">No matches</li>}
        </ul>
      )}
    </div>
  );
}
