import { useState, useEffect } from "react";
import { toast } from "sonner";
import { saveSetting, useSiteSettings, type SiteSettings } from "@/lib/site-settings";
import { useQueryClient } from "@tanstack/react-query";

const FIELDS: { key: keyof SiteSettings; label: string }[] = [
  { key: "logo_url", label: "Logo URL" },
  { key: "contact_email", label: "Contact Email" },
  { key: "contact_phone", label: "Contact Phone" },
  { key: "contact_address", label: "Address" },
  { key: "about_text", label: "About text (footer)" },
  { key: "facebook_url", label: "Facebook URL" },
  { key: "instagram_url", label: "Instagram URL" },
  { key: "tiktok_url", label: "TikTok URL" },
  { key: "whatsapp_url", label: "WhatsApp link (e.g. https://wa.me/96176477025)" },
  { key: "whatsapp_number", label: "WhatsApp number (digits only, used by floating button)" },
  {
    key: "flash_sale_ends_at",
    label: "Flash sale ends at (ISO datetime, e.g. 2026-06-15T20:00:00Z)",
  },
  { key: "free_gift_enabled", label: "Free gift enabled (true/false)" },
  { key: "free_gift_threshold", label: "Free gift threshold ($)" },
  { key: "free_gift_product_id", label: "Free gift product ID" },
];

export default function AdminSettings() {
  const settings = useSiteSettings();
  const [draft, setDraft] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();

  useEffect(() => {
    setDraft(settings); /* eslint-disable-next-line */
  }, [settings.logo_url]);

  async function save() {
    setSaving(true);
    for (const f of FIELDS) {
      const v = draft[f.key];
      if (v !== undefined && v !== null) {
        const { error } = await saveSetting(f.key as string, String(v));
        if (error) {
          toast.error(`${f.label}: ${error.message}`);
          setSaving(false);
          return;
        }
      }
    }
    setSaving(false);
    toast.success("Settings saved");
    qc.invalidateQueries({ queryKey: ["site-settings"] });
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-bold mb-4">Site Settings</h1>
      <div className="bg-white border border-pink-100 rounded-xl p-4 space-y-3">
        {FIELDS.map((f) => (
          <div key={f.key as string}>
            <label className="block text-xs text-gray-600 mb-1">{f.label}</label>
            {f.key === "about_text" ? (
              <textarea
                value={draft[f.key] || ""}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                className="w-full rounded-lg border border-pink-300 px-3 py-2 min-h-20"
              />
            ) : (
              <input
                value={draft[f.key] || ""}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                className="w-full rounded-lg border border-pink-300 px-3 py-2"
              />
            )}
          </div>
        ))}
        <button onClick={save} disabled={saving} className="btn-pink">
          {saving ? "Saving…" : "Save Settings"}
        </button>
      </div>
    </div>
  );
}
