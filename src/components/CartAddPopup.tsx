import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X, ShoppingCart, Check } from "lucide-react";
import { toast } from "sonner";
import { supabase, type Product } from "@/lib/supabase";
import { cart } from "@/lib/cart";

type Payload = { product: Product };

export default function CartAddPopup() {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<Product | null>(null);
  const [recs, setRecs] = useState<Product[]>([]);

  useEffect(() => {
    const handler = async (e: Event) => {
      const detail = (e as CustomEvent<Payload>).detail;
      if (!detail?.product) return;
      setAdded(detail.product);
      setOpen(true);
      setRecs([]);
      const ids = (detail.product as any).recommended_ids as number[] | null | undefined;
      if (ids && ids.length) {
        const { data } = await supabase.from("all_products").select("*").in("id", ids).limit(8);
        setRecs((data || []) as Product[]);
      }
    };
    window.addEventListener("cart:added", handler as EventListener);
    return () => window.removeEventListener("cart:added", handler as EventListener);
  }, []);

  if (!open || !added) return null;
  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 flex items-end md:items-center justify-center p-3"
      onClick={() => setOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-auto p-5 relative"
      >
        <button
          onClick={() => setOpen(false)}
          className="absolute top-3 right-3 p-1.5 rounded-full hover:bg-pink-50"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 text-green-600 font-semibold">
          <Check className="w-5 h-5" /> Added to cart
        </div>
        <div className="flex gap-3 mt-3 items-center">
          {added.image_url && (
            <img src={added.image_url} className="w-16 h-16 rounded-lg object-cover" alt="" />
          )}
          <div className="flex-1 min-w-0">
            <div className="font-medium truncate">{added.product_name}</div>
            <div className="text-pink-600 font-semibold">
              ${Number(added.price_after).toFixed(2)}
            </div>
          </div>
        </div>

        {recs.length > 0 && (
          <>
            <div className="mt-5 mb-2 font-display font-bold text-lg">You may also like</div>
            <div className="grid grid-cols-2 gap-3">
              {recs.map((r) => (
                <div key={r.id} className="border border-pink-100 rounded-xl p-2 flex flex-col">
                  <Link to={`/product/${r.id}`} onClick={() => setOpen(false)} className="block">
                    {r.image_url && (
                      <img
                        src={r.image_url}
                        className="w-full h-24 object-cover rounded-lg"
                        alt={r.product_name}
                      />
                    )}
                    <div className="text-xs font-medium mt-1 line-clamp-2">{r.product_name}</div>
                  </Link>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-pink-600 font-semibold text-sm">
                      ${Number(r.price_after).toFixed(2)}
                    </span>
                    <button
                      onClick={() => {
                        cart.add(r);
                        toast.success("Added");
                      }}
                      className="bg-black text-white rounded-full p-1.5 hover:bg-gray-900"
                      aria-label="Add"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-2 mt-5">
          <button onClick={() => setOpen(false)} className="btn-outline">
            Continue shopping
          </button>
          <Link to="/cart" onClick={() => setOpen(false)} className="btn-pink text-center">
            View cart
          </Link>
        </div>
      </div>
    </div>
  );
}
