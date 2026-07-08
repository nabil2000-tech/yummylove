import { createFileRoute } from "@tanstack/react-router";
import { SpaMount } from "@/spa-mount";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Yummy Products LB | Beauty Products in Lebanon" },
      {
        name: "description",
        content:
          "Shop beauty products in Lebanon and Beirut from Yummy Products LB: skincare, body care, oils, bath bombs, gifts, and delivery across Lebanon.",
      },
      { property: "og:title", content: "Yummy Products LB | Beauty Products in Lebanon" },
      {
        property: "og:description",
        content: "Beauty products in Lebanon and Beirut with fast delivery from Yummy Products LB.",
      },
      { property: "og:url", content: "/" },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: SpaMount,
});
