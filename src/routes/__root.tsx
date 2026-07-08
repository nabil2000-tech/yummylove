import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

const siteTitle = "Yummy Products LB | Natural Body & Facial Care – #1 in Lebanon";
const siteDescription =
  "Yummy Products LB offers natural body and facial care. Shop makhmaria, body oils, bath bombs, and more for a healthy, glowing body.";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: siteTitle },
      { name: "description", content: siteDescription },
      { name: "author", content: "Yummy Products LB" },
      { name: "application-name", content: "Yummy Products LB" },
      { name: "apple-mobile-web-app-title", content: "Yummy LB" },
      { name: "theme-color", content: "#ec407a" },
      { property: "og:site_name", content: "Yummy Products LB" },
      { property: "og:title", content: siteTitle },
      { property: "og:description", content: siteDescription },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: siteTitle },
      { name: "twitter:description", content: siteDescription },
      { title: "Yummy Products LB | Beauty Products in Lebanon" },
      { property: "og:title", content: "Yummy Products LB | Beauty Products in Lebanon" },
      { name: "twitter:title", content: "Yummy Products LB | Beauty Products in Lebanon" },
      {
        name: "description",
        content:
          "Shop beauty products in Lebanon and Beirut from Yummy Products LB: skincare, body care, oils, bath bombs, gifts, and delivery across Lebanon.",
      },
      {
        property: "og:description",
        content:
          "Shop beauty products in Lebanon and Beirut from Yummy Products LB: skincare, body care, oils, bath bombs, gifts, and delivery across Lebanon.",
      },
      {
        name: "twitter:description",
        content:
          "Shop beauty products in Lebanon and Beirut from Yummy Products LB: skincare, body care, oils, bath bombs, gifts, and delivery across Lebanon.",
      },
      {
        property: "og:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/edccedcd-1c2a-4797-a9cf-91b5d1d84449/id-preview-8632be9d--922452bd-4dc8-4746-9f38-028c0043aaca.lovable.app-1783148330836.png",
      },
      {
        name: "twitter:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/edccedcd-1c2a-4797-a9cf-91b5d1d84449/id-preview-8632be9d--922452bd-4dc8-4746-9f38-028c0043aaca.lovable.app-1783148330836.png",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.json" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "BeautySalon",
          name: "Yummy Products LB",
          url: "/",
          logo: "/logo.png",
          image: "/logo.png",
          description: siteDescription,
          address: {
            "@type": "PostalAddress",
            addressLocality: "Beirut",
            addressCountry: "LB",
          },
          areaServed: "Lebanon",
          sameAs: [
            "https://www.facebook.com/yummmy.lb",
            "https://www.instagram.com/yummyproducts.lb/",
            "https://www.tiktok.com/@yummylb",
          ],
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Yummy Products LB",
          url: "/",
          potentialAction: {
            "@type": "SearchAction",
            target: "/shop?q={search_term_string}",
            "query-input": "required name=search_term_string",
          },
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
