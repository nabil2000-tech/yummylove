import { useSiteSettings } from "@/lib/site-settings";
import { WhatsAppIcon } from "./SocialIcons";

export default function WhatsAppFloat() {
  const { whatsapp_url, whatsapp_number } = useSiteSettings();
  const href = whatsapp_url || (whatsapp_number ? `https://wa.me/${whatsapp_number}` : "");
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat on WhatsApp"
      className="fixed bottom-5 right-5 z-50 w-14 h-14 rounded-full bg-[#25D366] text-white flex items-center justify-center shadow-xl hover:scale-110 transition-transform animate-pulse-slow"
      style={{ boxShadow: "0 8px 24px rgba(37,211,102,.45)" }}
    >
      <WhatsAppIcon className="w-7 h-7" />
    </a>
  );
}
