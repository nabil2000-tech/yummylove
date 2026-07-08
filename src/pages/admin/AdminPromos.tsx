import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2, Plus } from "lucide-react";
import { supabase, type PromoCode } from "@/lib/supabase";

const empty = {
  code: "",
  discount_percent: 0,
  discount_amount: 0,
  min_order: 0,
  active: true,
  expires_at: "",
  is_hidden: false,
  free_gift: false,
};

export default function AdminPromos() {
  const qc = useQueryClient();
  const [form, setForm] = useState<any>(empty);
  const { data: codes = [] } = useQuery({
    queryKey: ["admin-promos"],
    queryFn: async () => {
      const { data } = await supabase
        .from("promo_codes")
        .select("*")
        .order("created_at", { ascending: false });
      return (data || []) as PromoCode[];
    },
  });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...form, code: form.code.toUpperCase(), expires_at: form.expires_at || null };
    const { error } = await supabase.from("promo_codes").insert(payload);
    if (error) return toast.error(error.message);
    setForm(empty);
    qc.invalidateQueries({ queryKey: ["admin-promos"] });
    toast.success("Created");
  }
  async function del(id: number) {
    await supabase.from("promo_codes").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin-promos"] });
  }
  async function toggle(c: PromoCode) {
    await supabase.from("promo_codes").update({ active: !c.active }).eq("id", c.id);
    qc.invalidateQueries({ queryKey: ["admin-promos"] });
  }
  async function toggleField(c: PromoCode, field: "is_hidden" | "free_gift") {
    await supabase
      .from("promo_codes")
      .update({ [field]: !c[field] } as any)
      .eq("id", c.id);
    qc.invalidateQueries({ queryKey: ["admin-promos"] });
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-bold mb-4">Promo Codes</h1>
      <form
        onSubmit={add}
        className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-4 bg-pink-50 p-4 rounded-xl"
      >
        <input
          placeholder="CODE"
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <input
          type="number"
          placeholder="% off"
          value={form.discount_percent}
          onChange={(e) => setForm({ ...form, discount_percent: +e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <input
          type="number"
          step="0.01"
          placeholder="$ off"
          value={form.discount_amount}
          onChange={(e) => setForm({ ...form, discount_amount: +e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <input
          type="number"
          step="0.01"
          placeholder="Min order"
          value={form.min_order}
          onChange={(e) => setForm({ ...form, min_order: +e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <input
          type="date"
          value={form.expires_at}
          onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={form.is_hidden}
            onChange={(e) => setForm({ ...form, is_hidden: e.target.checked })}
          />{" "}
          Hidden (must type)
        </label>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={form.free_gift}
            onChange={(e) => setForm({ ...form, free_gift: e.target.checked })}
          />{" "}
          Unlocks 🎁 free gift
        </label>
        <button className="btn-pink flex items-center gap-1 justify-center">
          <Plus className="w-4 h-4" /> Add
        </button>
      </form>
      <ul className="bg-white border border-pink-100 rounded-xl divide-y divide-pink-50">
        {codes.map((c) => (
          <li key={c.id} className="flex justify-between items-center p-3">
            <div>
              <b>{c.code}</b>
              <span className="ml-2 text-sm text-gray-600">
                {c.discount_percent ? `${c.discount_percent}%` : `$${c.discount_amount}`} off
                {c.min_order ? ` · min $${c.min_order}` : ""}
                {c.expires_at ? ` · until ${new Date(c.expires_at).toLocaleDateString()}` : ""}
                {c.is_hidden ? " · hidden" : ""}
                {c.free_gift ? " · 🎁 free gift" : ""}
              </span>
            </div>
            <div className="flex gap-2 items-center">
              <button
                onClick={() => toggleField(c, "is_hidden")}
                className={`text-xs px-2 py-1 rounded-full ${c.is_hidden ? "bg-purple-100 text-purple-700" : "bg-gray-100"}`}
              >
                {c.is_hidden ? "Hidden" : "Public"}
              </button>
              <button
                onClick={() => toggleField(c, "free_gift")}
                className={`text-xs px-2 py-1 rounded-full ${c.free_gift ? "bg-pink-100 text-pink-700" : "bg-gray-100"}`}
              >
                🎁
              </button>
              <button
                onClick={() => toggle(c)}
                className={`text-xs px-3 py-1 rounded-full ${c.active ? "bg-green-100 text-green-700" : "bg-gray-200"}`}
              >
                {c.active ? "Active" : "Inactive"}
              </button>
              <button onClick={() => del(c.id)} className="text-red-500 p-1.5">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
