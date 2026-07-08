import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";

/**
 * Subscribes once to all relevant tables and invalidates react-query caches
 * so the site updates live without a manual refresh.
 *
 * Invalidations are debounced per-table (300ms) so a burst of admin edits
 * or an import-storm doesn't fan out into a refetch storm — critical for
 * keeping egress flat when many customers are online at the same time.
 */
export function useRealtimeSync() {
  const qc = useQueryClient();
  const timers = useRef<Record<string, ReturnType<typeof setTimeout> | null>>({});

  useEffect(() => {
    const debounce = (key: string, keys: string[][]) => {
      if (timers.current[key]) clearTimeout(timers.current[key]!);
      timers.current[key] = setTimeout(() => {
        for (const k of keys) qc.invalidateQueries({ queryKey: k });
        timers.current[key] = null;
      }, 300);
    };

    const ch = supabase
      .channel("site-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "all_products" }, () => {
        debounce("all_products", [["admin-products"], ["products"], ["featured"], ["product"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "categories" }, () => {
        debounce("categories", [["categories"], ["admin-categories"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "banners" }, () => {
        debounce("banners", [["banners"], ["admin-banners"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "reviews" }, () => {
        debounce("reviews", [["reviews"], ["admin-reviews"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        debounce("orders", [["orders"], ["admin-orders"]]);
      })
      .subscribe();

    return () => {
      Object.values(timers.current).forEach((t) => t && clearTimeout(t));
      timers.current = {};
      supabase.removeChannel(ch);
    };
  }, [qc]);
}
