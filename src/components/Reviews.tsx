import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Star, Upload } from "lucide-react";
import { supabase, type Review } from "@/lib/supabase";
import { imageProxyPath } from "@/lib/images";

function Stars({
  value,
  onChange,
  size = 5,
}: {
  value: number;
  onChange?: (n: number) => void;
  size?: number;
}) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange?.(n)}
          disabled={!onChange}
          className={n <= value ? "text-amber-400" : "text-gray-300"}
          aria-label={`${n} star`}
        >
          <Star className={`w-${size} h-${size}`} fill="currentColor" />
        </button>
      ))}
    </div>
  );
}

export default function Reviews() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { data: reviews = [] } = useQuery({
    queryKey: ["reviews-public"],
    queryFn: async () => {
      const { data } = await supabase
        .from("reviews")
        .select("*")
        .eq("approved", true)
        .order("created_at", { ascending: false })
        .limit(20);
      return (data || []) as Review[];
    },
  });

  async function upload(file: File) {
    setUploading(true);
    const path = `reviews/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error } = await supabase.storage
      .from("product-images")
      .upload(path, file, { upsert: true });
    if (error) {
      setUploading(false);
      return toast.error(error.message);
    }
    setImageUrl(imageProxyPath(path));
    setUploading(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !comment.trim()) return toast.error("Name and comment required");
    setSubmitting(true);
    const { error } = await supabase.from("reviews").insert({
      name: name.trim(),
      rating,
      comment: comment.trim(),
      image_url: imageUrl || null,
    });
    setSubmitting(false);
    if (error) return toast.error(error.message);
    toast.success("Thanks! Your review is pending approval.");
    setName("");
    setRating(5);
    setComment("");
    setImageUrl("");
    qc.invalidateQueries({ queryKey: ["reviews-public"] });
  }

  return (
    <section className="max-w-7xl mx-auto px-4 py-12">
      <h2 className="font-display text-3xl font-bold text-center mb-2">What Customers Say</h2>
      <p className="text-center text-gray-600 text-sm mb-8">
        Real reviews from real Yummy lovers 💕
      </p>

      {reviews.length > 0 && (
        <div className="grid md:grid-cols-3 gap-4 mb-10">
          {reviews.slice(0, 6).map((r) => (
            <div key={r.id} className="bg-white border border-pink-100 rounded-2xl p-4">
              {r.image_url && (
                <img
                  src={r.image_url}
                  alt=""
                  className="w-full h-40 object-cover rounded-lg mb-3"
                />
              )}
              <Stars value={r.rating} />
              <p className="text-sm text-gray-700 mt-2 line-clamp-5">{r.comment}</p>
              <div className="text-xs text-gray-500 mt-2">— {r.name}</div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="bg-pink-50 rounded-2xl p-6 max-w-2xl mx-auto space-y-3">
        <h3 className="font-display font-bold text-xl">Leave a review</h3>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          className="w-full rounded-lg border border-pink-300 px-3 py-2"
        />
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">Rating:</span>
          <Stars value={rating} onChange={setRating} />
        </div>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Tell us what you loved…"
          className="w-full rounded-lg border border-pink-300 px-3 py-2 min-h-24"
        />
        <div className="flex items-center gap-3">
          <label className="btn-outline text-sm py-2 cursor-pointer inline-flex items-center gap-2">
            <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : "Add photo (optional)"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
          </label>
          {imageUrl && <img src={imageUrl} className="w-14 h-14 rounded object-cover" alt="" />}
        </div>
        <button disabled={submitting} className="btn-pink w-full disabled:opacity-50">
          {submitting ? "Sending…" : "Submit review"}
        </button>
      </form>
    </section>
  );
}
