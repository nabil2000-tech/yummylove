import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Trash2, Star } from "lucide-react";
import { supabase, type Review } from "@/lib/supabase";

export default function AdminReviews() {
  const qc = useQueryClient();
  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reviews")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as Review[];
    },
  });

  function inv() {
    qc.invalidateQueries({ queryKey: ["admin-reviews"] });
    qc.invalidateQueries({ queryKey: ["reviews-public"] });
  }

  async function approve(r: Review) {
    const { error } = await supabase
      .from("reviews")
      .update({ approved: !r.approved })
      .eq("id", r.id);
    if (error) return toast.error(error.message);
    toast.success(r.approved ? "Hidden" : "Approved");
    inv();
  }
  async function del(id: number) {
    if (!confirm("Delete this review?")) return;
    const { error } = await supabase.from("reviews").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    inv();
  }

  const pending = reviews.filter((r) => !r.approved);
  const approved = reviews.filter((r) => r.approved);

  return (
    <div>
      <h1 className="font-display text-2xl font-bold mb-4">Reviews</h1>
      {isLoading && <div>Loading…</div>}

      {pending.length > 0 && (
        <>
          <h2 className="font-semibold text-pink-600 mb-2">Pending ({pending.length})</h2>
          <List items={pending} approve={approve} del={del} />
        </>
      )}

      <h2 className="font-semibold text-gray-700 mt-6 mb-2">Approved ({approved.length})</h2>
      <List items={approved} approve={approve} del={del} />
    </div>
  );
}

function List({
  items,
  approve,
  del,
}: {
  items: Review[];
  approve: (r: Review) => void;
  del: (id: number) => void;
}) {
  if (!items.length) return <div className="text-sm text-gray-500 py-4">None.</div>;
  return (
    <ul className="space-y-2">
      {items.map((r) => (
        <li key={r.id} className="flex gap-3 bg-white border border-pink-100 rounded-xl p-3">
          {r.image_url && (
            <img src={r.image_url} alt="" className="w-16 h-16 rounded object-cover shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <b>{r.name}</b>
              <div className="flex">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-3 h-3 ${n <= r.rating ? "text-amber-400" : "text-gray-300"}`}
                    fill="currentColor"
                  />
                ))}
              </div>
              <span className="text-xs text-gray-400">
                {new Date(r.created_at).toLocaleDateString()}
              </span>
            </div>
            <div className="text-sm text-gray-700">{r.comment}</div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => approve(r)}
              title={r.approved ? "Hide" : "Approve"}
              className={`p-2 rounded ${r.approved ? "bg-green-100 text-green-700" : "bg-gray-100 hover:bg-green-100"}`}
            >
              <Check className="w-4 h-4" />
            </button>
            <button onClick={() => del(r.id)} className="p-2 rounded text-red-500 hover:bg-red-50">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
