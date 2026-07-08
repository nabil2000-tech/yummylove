import { createFileRoute } from "@tanstack/react-router";
import { BACKEND_URL } from "@/lib/backend-config";

export const Route = createFileRoute("/api/public/img/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const key = (params as { _splat?: string })._splat ?? "";
        if (!key) return new Response("Bad Request", { status: 400 });

        const upstream = `${BACKEND_URL}/storage/v1/object/public/product-images/${encodeURI(key)}`;
        const response = await fetch(upstream, {
          headers: { accept: "image/avif,image/webp,image/*,*/*" },
        });

        if (!response.ok || !response.body) {
          return new Response("Image not found", { status: 404 });
        }

        return new Response(response.body, {
          headers: {
            "content-type": response.headers.get("content-type") || mimeFor(key),
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});

function mimeFor(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "avif") return "image/avif";
  if (ext === "gif") return "image/gif";
  if (ext === "svg") return "image/svg+xml";
  return "application/octet-stream";
}
