import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2, Plus, Upload, GripVertical } from "lucide-react";
import { supabase, type Banner } from "@/lib/supabase";
import { imageProxyPath } from "@/lib/images";

const PLACEMENTS = [
  { key: "home", label: "Home page" },
  { key: "shop", label: "Shop / category" },
  { key: "product", label: "Product page" },
  { key: "cart", label: "Cart page" },
  { key: "checkout", label: "Checkout page" },
];

const empty = {
  title: "",
  subtitle: "",
  image_url: "",
  link: "/shop",
  active: true,
  sort_order: 0,
  placement: [] as string[],
};

export default function AdminBanners() {
  const qc = useQueryClient();
  const [form, setForm] = useState<any>(empty);
  const [uploading, setUploading] = useState(false);

  const { data: banners = [], error: loadError } = useQuery({
    queryKey: ["admin-banners"],
    queryFn: async () => {
      const { data, error } = await supabase.from("banners").select("*").order("sort_order");
      if (error) throw error;
      return (data || []) as Banner[];
    },
  });

  async function upload(originalFile: File) {
    setUploading(true);
    const { compressImage } = await import("@/lib/compress-image");
    const file = await compressImage(originalFile, { maxDim: 2400, quality: 0.88 });
    const path = `banners/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error } = await supabase.storage
      .from("product-images")
      .upload(path, file, { upsert: true, cacheControl: "31536000", contentType: file.type });
    if (error) {
      setUploading(false);
      return toast.error(error.message);
    }
    setForm((f: any) => ({ ...f, image_url: imageProxyPath(path) }));
    setUploading(false);
    toast.success("Image uploaded");
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title) return toast.error("Title required");
    const payload = {
      ...form,
      sort_order: Number(form.sort_order) || 0,
      placement: form.placement || [],
    };
    const { error } = await supabase.from("banners").insert(payload);
    if (error) return toast.error(error.message);
    setForm(empty);
    qc.invalidateQueries({ queryKey: ["admin-banners"] });
    qc.invalidateQueries({ queryKey: ["banners"] });
    toast.success("Banner added");
  }

  async function del(id: number) {
    if (!confirm("Delete this banner?")) return;
    const { error } = await supabase.from("banners").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    qc.invalidateQueries({ queryKey: ["admin-banners"] });
    qc.invalidateQueries({ queryKey: ["banners"] });
  }

  async function toggleActive(b: Banner) {
    const { error } = await supabase.from("banners").update({ active: !b.active }).eq("id", b.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["admin-banners"] });
    qc.invalidateQueries({ queryKey: ["banners"] });
  }

  async function updatePlacement(b: Banner, key: string) {
    const cur = new Set<string>(((b as any).placement as string[] | null) || []);
    if (cur.has(key)) cur.delete(key);
    else cur.add(key);
    const { error } = await supabase
      .from("banners")
      .update({ placement: Array.from(cur) })
      .eq("id", b.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["admin-banners"] });
    qc.invalidateQueries({ queryKey: ["banners"] });
  }

  function togglePlacementForm(key: string) {
    const cur = new Set<string>(form.placement || []);
    if (cur.has(key)) cur.delete(key);
    else cur.add(key);
    setForm({ ...form, placement: Array.from(cur) });
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-bold mb-4">Promo Banners</h1>
      {loadError && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded mb-3 text-sm">
          {(loadError as any).message}
        </div>
      )}
      <form
        onSubmit={add}
        className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4 bg-pink-50 p-4 rounded-xl"
      >
        <input
          placeholder="Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <input
          placeholder="Subtitle"
          value={form.subtitle}
          onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <input
          placeholder="Image URL"
          value={form.image_url}
          onChange={(e) => setForm({ ...form, image_url: e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2 md:col-span-2"
        />
        <label className="btn-outline text-sm py-2 cursor-pointer inline-flex items-center gap-2 justify-center">
          <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Upload image"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
        <input
          placeholder="Link (e.g. /shop)"
          value={form.link}
          onChange={(e) => setForm({ ...form, link: e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <input
          type="number"
          placeholder="Sort order"
          value={form.sort_order}
          onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
          className="rounded-lg border border-pink-300 px-3 py-2"
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />{" "}
          Active
        </label>
        <div className="md:col-span-2">
          <div className="text-xs font-semibold mb-1">
            Show on (leave all unchecked = show on every page)
          </div>
          <div className="flex flex-wrap gap-1">
            {PLACEMENTS.map((p) => {
              const active = (form.placement || []).includes(p.key);
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => togglePlacementForm(p.key)}
                  className={`text-xs px-2 py-1 rounded-full border ${active ? "bg-pink-600 text-white border-pink-600" : "border-pink-300 text-pink-700"}`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
        {form.image_url && (
          <img
            src={form.image_url}
            className="w-32 h-20 object-cover rounded md:col-span-2"
            alt=""
          />
        )}
        <button className="btn-pink md:col-span-2 flex items-center gap-1 justify-center">
          <Plus className="w-4 h-4" /> Add Banner
        </button>
      </form>
      <p className="text-xs text-gray-500 mb-2">
        Drag the handle to reorder how banners appear on the website.
      </p>
      <ul className="bg-white border border-pink-100 rounded-xl divide-y divide-pink-50">
        {banners.map((b, idx) => {
          const placement = ((b as any).placement as string[] | null) || [];
          return (
            <li
              key={b.id}
              className="p-3 gap-3"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", String(idx));
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }}
              onDrop={async (e) => {
                e.preventDefault();
                const from = Number(e.dataTransfer.getData("text/plain"));
                if (Number.isNaN(from) || from === idx) return;
                const next = [...banners];
                const [moved] = next.splice(from, 1);
                next.splice(idx, 0, moved);
                // persist new sort_order for all
                await Promise.all(
                  next.map((bn, i) =>
                    supabase.from("banners").update({ sort_order: i }).eq("id", bn.id),
                  ),
                );
                qc.invalidateQueries({ queryKey: ["admin-banners"] });
                qc.invalidateQueries({ queryKey: ["banners"] });
              }}
            >
              <div className="flex items-center gap-3">
                <button
                  className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-pink-600"
                  title="Drag to reorder"
                >
                  <GripVertical className="w-5 h-5" />
                </button>
                {b.image_url && (
                  <img
                    src={b.image_url}
                    className="w-16 h-12 object-contain rounded bg-pink-50"
                    alt=""
                  />
                )}
                <div className="flex-1">
                  <b>{b.title}</b>
                  <div className="text-xs text-gray-500">
                    {b.subtitle} · #{b.sort_order}
                  </div>
                </div>
                <button
                  onClick={() => toggleActive(b)}
                  className={`text-xs px-2 py-1 rounded-full ${b.active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}
                >
                  {b.active ? "Active" : "Hidden"}
                </button>
                <button onClick={() => del(b.id)} className="text-red-500 p-1.5">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1 mt-2 pl-1">
                <span className="text-[11px] text-gray-500 mr-1">Pages:</span>
                {PLACEMENTS.map((p) => {
                  const active = placement.includes(p.key);
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => updatePlacement(b, p.key)}
                      className={`text-[11px] px-2 py-0.5 rounded-full border ${active ? "bg-pink-600 text-white border-pink-600" : "border-pink-200 text-pink-700 hover:bg-pink-50"}`}
                    >
                      {p.label}
                    </button>
                  );
                })}
                {placement.length === 0 && (
                  <span className="text-[11px] text-gray-400">(everywhere)</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
