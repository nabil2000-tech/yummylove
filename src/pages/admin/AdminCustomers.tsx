import { useQuery } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { Search, User, Phone, Mail, MapPin, Package, DollarSign } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Row = {
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  customer_birthday?: string;
  address?: string;
  city?: string;
  orders: number;
  spent: number;
  product_imgs: string[];
};

export default function AdminCustomers() {
  const [q, setQ] = useState("");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-customers"],
    queryFn: async (): Promise<Row[]> => {
      const { data: customers } = await supabase
        .from("customers")
        .select("full_name,phone,email,birthday,address,city,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);

      const { data: orders } = await supabase
        .from("orders")
        .select("customer_name,customer_phone,customer_email,customer_birthday,total,items")
        .limit(5000);

      const map = new Map<string, Row>();
      (customers || []).forEach((c: any) => {
        const k = c.phone || c.email || c.full_name;
        if (!k) return;
        map.set(k, {
          customer_name: c.full_name,
          customer_phone: c.phone,
          customer_email: c.email,
          customer_birthday: c.birthday,
          address: c.address,
          city: c.city,
          orders: 0,
          spent: 0,
          product_imgs: [],
        });
      });
      (orders || []).forEach((o: any) => {
        const k = o.customer_phone || o.customer_email || o.customer_name;
        if (!k) return;
        if (!map.has(k)) {
          map.set(k, {
            customer_name: o.customer_name,
            customer_phone: o.customer_phone,
            customer_email: o.customer_email,
            customer_birthday: o.customer_birthday,
            orders: 0,
            spent: 0,
            product_imgs: [],
          });
        }
        const c = map.get(k)!;
        c.orders += 1;
        // Real, per-order spend is derived from stored total. Falls back to
        // recomputing from line items if the stored total was ever wrong.
        const storedTotal = Number(o.total);
        if (Number.isFinite(storedTotal) && storedTotal > 0) {
          c.spent += storedTotal;
        } else if (Array.isArray(o.items)) {
          c.spent += o.items.reduce(
            (s: number, i: any) => s + (Number(i?.price) || 0) * (Number(i?.qty) || 0),
            0,
          );
        }
        if (!c.customer_birthday && o.customer_birthday) c.customer_birthday = o.customer_birthday;
        if (Array.isArray(o.items)) {
          for (const it of o.items) {
            const img = it?.image || it?.image_url;
            if (img && c.product_imgs.length < 6 && !c.product_imgs.includes(img)) {
              c.product_imgs.push(img);
            }
          }
        }
      });
      return [...map.values()].sort((a, b) => b.spent - a.spent);
    },
  });

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) =>
      [r.customer_name, r.customer_phone, r.customer_email, r.city]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle)),
    );
  }, [rows, q]);

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <h1 className="font-display text-xl sm:text-2xl font-bold">
          Customers <span className="text-pink-500 font-normal">({filtered.length})</span>
        </h1>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, phone, email, city…"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-full border border-pink-200 bg-white focus:outline-none focus:ring-2 focus:ring-pink-300"
          />
        </div>
      </div>

      {isLoading && (
        <div className="bg-white border border-pink-100 rounded-2xl p-8 text-center text-sm text-slate-400">
          Loading customers…
        </div>
      )}

      {!isLoading && filtered.length === 0 && (
        <div className="bg-white border border-pink-100 rounded-2xl p-8 text-center text-sm text-slate-400">
          No customers match your search.
        </div>
      )}

      {/* Mobile: stacked cards. Desktop (sm+): compact table wrapped in
          overflow-x-auto so it never forces the page itself to scroll. */}
      <div className="grid gap-3 sm:hidden">
        {filtered.map((c, i) => (
          <div key={i} className="bg-white border border-pink-100 rounded-2xl p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                  {c.customer_name || "—"}
                </div>
                {c.customer_phone && (
                  <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                    <Phone className="w-3 h-3 shrink-0" /> {c.customer_phone}
                  </div>
                )}
                {c.customer_email && (
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 truncate">
                    <Mail className="w-3 h-3 shrink-0" />{" "}
                    <span className="truncate">{c.customer_email}</span>
                  </div>
                )}
                {c.city && (
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                    <MapPin className="w-3 h-3 shrink-0" /> {c.city}
                  </div>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="text-base font-bold text-pink-600 tabular-nums">
                  ${c.spent.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 inline-flex items-center gap-1">
                  <Package className="w-3 h-3" /> {c.orders} order{c.orders !== 1 ? "s" : ""}
                </div>
              </div>
            </div>
            {c.product_imgs.length > 0 && (
              <div className="mt-3 flex gap-1.5 overflow-x-auto scrollbar-none -mx-1 px-1">
                {c.product_imgs.map((u, j) => (
                  <img
                    key={j}
                    src={u}
                    alt=""
                    loading="lazy"
                    className="w-9 h-9 rounded-lg object-cover border border-pink-100 shrink-0"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="hidden sm:block bg-white border border-pink-100 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-pink-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="p-3 font-medium">Name</th>
                <th className="p-3 font-medium">Phone</th>
                <th className="p-3 font-medium">Email</th>
                <th className="p-3 font-medium">City</th>
                <th className="p-3 font-medium text-right">Orders</th>
                <th className="p-3 font-medium text-right">Spent</th>
                <th className="p-3 font-medium">Bought</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c, i) => (
                <tr
                  key={i}
                  className="border-t border-pink-50 hover:bg-pink-50/40 transition-colors"
                >
                  <td className="p-2.5 font-medium text-slate-800">{c.customer_name || "—"}</td>
                  <td className="p-2.5 text-slate-600">{c.customer_phone || "—"}</td>
                  <td className="p-2.5 text-slate-500 truncate max-w-[220px]">
                    {c.customer_email || "—"}
                  </td>
                  <td className="p-2.5 text-slate-600">{c.city || "—"}</td>
                  <td className="p-2.5 text-right tabular-nums">{c.orders}</td>
                  <td className="p-2.5 text-right font-semibold text-pink-600 tabular-nums">
                    ${c.spent.toFixed(2)}
                  </td>
                  <td className="p-2.5">
                    <div className="flex gap-1">
                      {c.product_imgs.map((u, j) => (
                        <img
                          key={j}
                          src={u}
                          alt=""
                          loading="lazy"
                          className="w-8 h-8 rounded object-cover border border-pink-100"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                        />
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
