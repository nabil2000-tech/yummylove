/**
 * Client-side image compression before upload.
 * Downscales to a max dimension and re-encodes as WebP at high quality
 * to keep uploads snappy and storage lean without visible quality loss.
 */
export async function compressImage(
  file: File,
  opts: { maxDim?: number; quality?: number; mime?: string } = {},
): Promise<File> {
  const maxDim = opts.maxDim ?? 2000;
  const quality = opts.quality ?? 0.86;
  const mime = opts.mime ?? "image/webp";

  // Skip vectors / gifs — encoding them would destroy them.
  if (/svg|gif/i.test(file.type)) return file;

  try {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;

    let { width, height } = bitmap;
    if (width <= maxDim && height <= maxDim && file.size < 300_000) {
      bitmap.close?.();
      return file;
    }

    const scale = Math.min(1, maxDim / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);

    const canvas =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement("canvas"), { width, height });
    (canvas as HTMLCanvasElement).width = width;
    (canvas as HTMLCanvasElement).height = height;
    const ctx = (canvas as HTMLCanvasElement).getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob: Blob | null =
      "convertToBlob" in canvas
        ? await (canvas as OffscreenCanvas).convertToBlob({ type: mime, quality })
        : await new Promise((r) => (canvas as HTMLCanvasElement).toBlob(r, mime, quality));
    if (!blob || blob.size >= file.size) return file;

    const ext = mime === "image/webp" ? "webp" : mime === "image/jpeg" ? "jpg" : "png";
    const base = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${base}.${ext}`, { type: mime, lastModified: Date.now() });
  } catch {
    return file;
  }
}
