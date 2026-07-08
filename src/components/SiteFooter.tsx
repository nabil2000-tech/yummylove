import { Link } from "react-router-dom";
import { Instagram, Facebook, MessageCircle, Music2, Mail, Phone, MapPin } from "lucide-react";
import { useSiteSettings } from "@/lib/site-settings";

export default function SiteFooter() {
  const s = useSiteSettings();
  const socials: { href?: string; label: string; icon: React.ReactNode }[] = [
    { href: s.instagram_url, label: "Instagram", icon: <Instagram className="h-4 w-4" /> },
    { href: s.facebook_url, label: "Facebook", icon: <Facebook className="h-4 w-4" /> },
    { href: s.tiktok_url, label: "TikTok", icon: <Music2 className="h-4 w-4" /> },
    {
      href:
        s.whatsapp_url || (s.whatsapp_number ? `https://wa.me/${s.whatsapp_number}` : undefined),
      label: "WhatsApp",
      icon: <MessageCircle className="h-4 w-4" />,
    },
  ];

  return (
    <footer className="bg-zinc-950 text-zinc-200 border-t border-zinc-900">
      <div className="max-w-7xl mx-auto px-4 py-14 grid md:grid-cols-3 gap-10">
        <div className="space-y-4">
          <h4 className="text-sm font-bold uppercase tracking-wider text-white">About Yummy</h4>
          <p className="text-xs leading-relaxed text-zinc-400 whitespace-pre-line">
            {s.about_text ||
              "Yummy Products LB offers natural body and facial care. Shop makhmaria, body oils, bath bombs, and more for a healthy, glowing body."}
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            {socials
              .filter((x) => x.href)
              .map((x) => (
                <a
                  key={x.label}
                  href={x.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={x.label}
                  className="inline-flex items-center justify-center h-9 w-9 rounded-full bg-white/5 hover:bg-pink-500 text-white/80 hover:text-white transition-colors"
                >
                  {x.icon}
                </a>
              ))}
          </div>
        </div>

        <div className="space-y-4">
          <h4 className="text-sm font-bold uppercase tracking-wider text-white">Quick Links</h4>
          <ul className="text-xs space-y-2">
            <li>
              <Link to="/shop" className="text-zinc-400 hover:text-pink-400">
                Shop All
              </Link>
            </li>
            <li>
              <Link to="/contact" className="text-zinc-400 hover:text-pink-400">
                Contact
              </Link>
            </li>
            <li>
              <Link to="/orders" className="text-zinc-400 hover:text-pink-400">
                Track Orders
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-bold uppercase tracking-wider text-white">Contact</h4>
          <ul className="text-xs space-y-2 text-zinc-400">
            {s.contact_email && (
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5" />{" "}
                <a href={`mailto:${s.contact_email}`} className="hover:text-pink-400">
                  {s.contact_email}
                </a>
              </li>
            )}
            {s.contact_phone && (
              <li className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5" />{" "}
                <a href={`tel:${s.contact_phone}`} className="hover:text-pink-400">
                  {s.contact_phone}
                </a>
              </li>
            )}
            {s.contact_address && (
              <li className="flex items-start gap-2">
                <MapPin className="h-3.5 w-3.5 mt-0.5" /> <span>{s.contact_address}</span>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-zinc-800 px-4 py-6 text-center text-xs text-zinc-500">
        <p>&copy; {new Date().getFullYear()} Yummy Products LB. All rights reserved.</p>
      </div>
    </footer>
  );
}
