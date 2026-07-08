import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Upload, Pencil } from "lucide-react";
import { supabase, type Category } from "@/lib/supabase";
import { imageProxyPath } from "@/lib/images";

export default function AdminCategories() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<any | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: cats = [] } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: async () => {
      const { data } = await supabase
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name");
      return (data || []) as any[];
    },
  });

  async function save() {
    if (!editing?.name) return toast.error("Name required");
    const slug = editing.slug || editing.name.toLowerCase().replace(/\s+/g, "-");
    const payload = {
      name: editing.name,
      slug,
      image_url: editing.image_url || null,
      sort_order: Number(editing.sort_order) || 0,
    };
    const { error } = editing.id
      ? await supabase.from("categories").update(payload).eq("id", editing.id)
      : await supabase.from("categories").insert(payload);
    if (error) return toast.error(error.message);
    toast.success("Saved");
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["admin-categories"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
  }

  async function updateOrder(id: number, sort_order: number) {
    const { error } = await supabase.from("categories").update({ sort_order }).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["admin-categories"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
  }

  async function del(id: number) {
    if (!confirm("Delete?")) return;
    await supabase.from("categories").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin-categories"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
  }

  async function upload(originalFile: File) {
    setUploading(true);
    const { compressImage } = await import("@/lib/compress-image");
    const file = await compressImage(originalFile, { maxDim: 1600, quality: 0.86 });
    const path = `categories/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error } = await supabase.storage
      .from("product-images")
      .upload(path, file, { upsert: true, cacheControl: "31536000", contentType: file.type });
    if (error) {
      setUploading(false);
      return toast.error(error.message);
    }
    setEditing((e: any) => ({ ...e, image_url: imageProxyPath(path) }));
    setUploading(false);
    toast.success("Image uploaded");
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="font-display text-2xl font-bold">Categories</h1>
        <button
          onClick={() =>
            setEditing({ name: "", slug: "", image_url: "", sort_order: cats.length + 1 })
          }
          className="btn-pink flex items-center gap-1"
        >
          <Plus className="w-4 h-4" /> New
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-2">
        Tip: lower numbers appear first. Change the number next to each category to reorder.
      </p>
      <ul className="bg-white border border-pink-100 rounded-xl divide-y divide-pink-50">
        {cats.map((c) => (
          <li key={c.id} className="flex justify-between items-center p-3">
            <div className="flex items-center gap-3">
              <input
                type="number"
                defaultValue={c.sort_order ?? 0}
                onBlur={(e) => {
                  const v = Number(e.target.value) || 0;
                  if (v !== (c.sort_order ?? 0)) updateOrder(c.id, v);
                }}
                className="w-16 text-center rounded-lg border border-pink-300 px-2 py-1 text-sm"
                title="Sort order"
              />
              {c.image_url ? (
                <img
                  src={c.image_url}
                  className="w-12 h-12 rounded-full object-cover border border-pink-200"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-pink-100" />
              )}
              <div>
                <b>{c.name}</b>
                <div className="text-xs text-gray-500">/{c.slug}</div>
              </div>
            </div>
            <div className="flex gap-1">
              <button onClick={() => setEditing(c)} className="p-1.5 hover:bg-pink-50 rounded">
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={() => del(c.id)}
                className="text-red-500 hover:bg-red-50 p-1.5 rounded"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      {editing && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 w-full max-w-md"
          >
            <h2 className="font-display font-bold text-xl mb-4">
              {editing.id ? "Edit" : "New"} Category
            </h2>
            <div className="space-y-3">
              <input
                placeholder="Name"
                value={editing.name || ""}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full rounded-lg border border-pink-300 px-3 py-2"
              />
              <input
                placeholder="Slug (optional)"
                value={editing.slug || ""}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                className="w-full rounded-lg border border-pink-300 px-3 py-2"
              />
              <input
                placeholder="Image URL"
                value={editing.image_url || ""}
                onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                className="w-full rounded-lg border border-pink-300 px-3 py-2"
              />
              <label className="block text-sm">
                <span className="text-gray-600">Display order (lower = first)</span>
                <input
                  type="number"
                  placeholder="0"
                  value={editing.sort_order ?? 0}
                  onChange={(e) => setEditing({ ...editing, sort_order: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-pink-300 px-3 py-2"
                />
              </label>
              <label className="btn-outline text-sm py-2 cursor-pointer inline-flex items-center gap-2">
                <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Upload image"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
                />
              </label>
              {editing.image_url && (
                <img
                  src={editing.image_url}
                  className="w-32 h-32 rounded-full object-cover border-4 border-pink-200"
                />
              )}
            </div>
            <div className="flex gap-2 mt-6 justify-end">
              <button onClick={() => setEditing(null)} className="btn-outline">
                Cancel
              </button>
              <button onClick={save} className="btn-pink">
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
