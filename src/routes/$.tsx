import { createFileRoute } from "@tanstack/react-router";
import { SpaMount } from "@/spa-mount";

// Catch-all: renders the SPA for any non-API, non-root path.
// `ssr: false` because react-router-dom's BrowserRouter is client-only.
export const Route = createFileRoute("/$")({
  ssr: false,
  component: SpaMount,
});
