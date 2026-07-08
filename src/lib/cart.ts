import { useEffect, useState } from "react";
import type { Product } from "./supabase";

export type CartItem = {
  id: number;
  name: string;
  price: number;
  image: string | null;
  image_url?: string | null;
  qty: number;
  [key: string]: any;
};
const KEY = "yummy_cart_v1";

function read(): CartItem[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}
function write(items: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event("cart:change"));
}

export const cart = {
  get: read,
  add(p: Product, qty = 1, availableStock: number | null = null) {
    const items = read();
    const i = items.find((x) => x.id === p.id);

    // Check stock before adding: Only if availableStock is a number
    if (i) {
      const nextQty = i.qty + qty;
      if (typeof availableStock === "number" && nextQty > availableStock) return;
      i.qty = nextQty;
    } else {
      if (typeof availableStock === "number" && qty > availableStock) return;
      items.push({
        id: p.id,
        name: p.product_name,
        price: Number(p.price_after),
        image: p.image_url,
        qty,
      });
    }
    write(items);
  },

  update(id: number, qty: number, availableStock: number | null = null) {
    // Reject NaN / non-finite / missing values — never let a bad input wipe an item's qty.
    const safeQty = Number.isFinite(qty) ? Math.floor(qty) : NaN;
    if (!Number.isFinite(safeQty)) return;
    const items = read().map((i) => {
      if (i.id === id) {
        if (typeof availableStock === "number" && safeQty > availableStock) {
          return i;
        }
        return { ...i, qty: Math.max(1, safeQty) };
      }
      return i;
    });
    write(items);
  },

  remove(id: number) {
    write(read().filter((i) => i.id !== id));
  },
  clear() {
    write([]);
  },
};

export function useCart() {
  const [items, setItems] = useState<CartItem[]>(read());
  useEffect(() => {
    const h = () => setItems(read());
    window.addEventListener("cart:change", h);
    window.addEventListener("storage", h);
    return () => {
      window.removeEventListener("cart:change", h);
      window.removeEventListener("storage", h);
    };
  }, []);
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const count = items.reduce((s, i) => s + i.qty, 0);
  return { items, subtotal, count };
}
