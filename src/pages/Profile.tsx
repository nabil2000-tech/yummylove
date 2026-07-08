import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { usePoints, notifyPointsChange } from "@/hooks/usePoints";
import { toast } from "sonner";
import {
  Sparkles,
  User as UserIcon,
  Phone,
  Mail,
  MapPin,
  LogOut,
  Package,
  Save,
  TrendingUp,
} from "lucide-react";

const TIERS = [
  { spend: 10, pts: 10, cash: 0.07 },
  { spend: 50, pts: 50, cash: 0.33 },
  { spend: 100, pts: 100, cash: 0.67 },
  { spend: 150, pts: 150, cash: 1.0 },
  { spend: 300, pts: 300, cash: 2.0 },
  { spend: 750, pts: 750, cash: 5.0 },
];

export default function Profile() {
  const { user, signOut, loading: authLoading } = useAuth();
  const { points, lifetime, refresh } = usePoints();
  const nav = useNavigate();

  const [profile, setProfile] = useState({
    full_name: "",
    phone: "",
    city: "",
    address: "",
    email: "",
  });
  const [orders, setOrders] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) nav("/login");
  }, [authLoading, user, nav]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data: p }, { data: o }, { data: l }] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name, phone, city, address, email")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("orders")
          .select("id, created_at, total, status, points_earned, points_redeemed")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("points_ledger")
          .select("id, delta, reason, created_at, order_id")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      if (p)
        setProfile({
          full_name: p.full_name || "",
          phone: p.phone || "",
          city: p.city || "",
          address: p.address || "",
          email: p.email || user.email || "",
        });
      setOrders(o || []);
      setLedger(l || []);
    })();
  }, [user]);

  async function saveProfile() {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        ...profile,
      },
      { onConflict: "id" },
    );
    setSaving(false);
    if (error) toast.error("Save failed", { description: error.message });
    else {
      toast.success("Profile saved");
      notifyPointsChange();
      refresh();
    }
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-neutral-50">
      <div className="bg-emerald-600 text-white text-center text-[11px] sm:text-xs font-semibold py-2 px-3">
        <MapPin className="w-3.5 h-3.5 inline mr-2" /> We currently deliver only inside Lebanon 🇱🇧
      </div>

      <div className="max-w-5xl mx-auto px-4 py-8 sm:py-12 space-y-8">
        {/* Header + points hero */}
        <div className="rounded-3xl bg-gradient-to-br from-pink-500 via-pink-600 to-rose-600 text-white p-6 sm:p-10 shadow-lg">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <p className="uppercase tracking-[0.3em] text-[10px] text-pink-100 mb-2">
                My Account
              </p>
              <h1 className="text-2xl sm:text-4xl font-light">{profile.full_name || user.email}</h1>
              <p className="text-pink-100 text-sm mt-1">{user.email}</p>
            </div>
            <button
              onClick={() => signOut().then(() => nav("/"))}
              className="text-xs px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 inline-flex items-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            <Stat
              icon={<Sparkles className="w-4 h-4" />}
              label="Available points"
              value={points.toLocaleString()}
            />
            <Stat
              icon={<TrendingUp className="w-4 h-4" />}
              label="Lifetime earned"
              value={lifetime.toLocaleString()}
            />
            <Stat icon={<Package className="w-4 h-4" />} label="Orders" value={orders.length} />
          </div>
        </div>

        {/* Points table */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-100 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-widest text-neutral-500 mb-4">
            How Rewards Work
          </h2>
          <p className="text-sm text-neutral-600 mb-4">
            You earn <b>1 point per $1 spent</b>. Redeem at <b>150 pts = $1</b> in checkout.
          </p>
          <div className="overflow-x-auto -mx-6 sm:mx-0">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-widest text-neutral-400 border-b border-neutral-100">
                  <th className="py-3 px-4">Order Amount</th>
                  <th className="py-3 px-4">Points Earned</th>
                  <th className="py-3 px-4">Cashback Value</th>
                </tr>
              </thead>
              <tbody>
                {TIERS.map((t) => (
                  <tr key={t.spend} className="border-b border-neutral-50 last:border-0">
                    <td className="py-3 px-4 font-medium">${t.spend}</td>
                    <td className="py-3 px-4">{t.pts} pts</td>
                    <td className="py-3 px-4 text-emerald-700 tabular-nums">
                      ${t.cash.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Profile form */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-100 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-widest text-neutral-500 mb-6">
            Delivery Profile
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Input
              icon={<UserIcon className="w-4 h-4" />}
              label="Full name"
              value={profile.full_name}
              onChange={(v) => setProfile({ ...profile, full_name: v })}
            />
            <Input
              icon={<Mail className="w-4 h-4" />}
              label="Email"
              value={profile.email}
              onChange={(v) => setProfile({ ...profile, email: v })}
              type="email"
            />
            <Input
              icon={<Phone className="w-4 h-4" />}
              label="Phone (+961...)"
              value={profile.phone}
              onChange={(v) => setProfile({ ...profile, phone: v })}
            />
            <Input
              icon={<MapPin className="w-4 h-4" />}
              label="City"
              value={profile.city}
              onChange={(v) => setProfile({ ...profile, city: v })}
            />
            <div className="sm:col-span-2">
              <Input
                icon={<MapPin className="w-4 h-4" />}
                label="Address"
                value={profile.address}
                onChange={(v) => setProfile({ ...profile, address: v })}
              />
            </div>
          </div>
          <button
            onClick={saveProfile}
            disabled={saving}
            className="mt-6 w-full sm:w-auto px-6 py-3 rounded-2xl bg-neutral-950 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-black disabled:opacity-50 active:scale-[0.98]"
          >
            <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save profile"}
          </button>
        </section>

        {/* Orders */}
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-100 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-sm font-bold uppercase tracking-widest text-neutral-500">
              Order History
            </h2>
            <Link to="/orders" className="text-xs text-pink-600 hover:underline">
              View all
            </Link>
          </div>
          {orders.length === 0 ? (
            <p className="text-sm text-neutral-500">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {orders.map((o) => (
                <li key={o.id} className="py-4 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium">#{o.id}</div>
                    <div className="text-xs text-neutral-500">
                      {new Date(o.created_at).toLocaleDateString()} • {o.status}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium tabular-nums">${Number(o.total).toFixed(2)}</div>
                    {o.points_earned > 0 && (
                      <div className="text-[11px] text-emerald-600">+{o.points_earned} pts</div>
                    )}
                    {o.points_redeemed > 0 && (
                      <div className="text-[11px] text-pink-600">−{o.points_redeemed} pts</div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Ledger */}
        {ledger.length > 0 && (
          <section className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-100 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-widest text-neutral-500 mb-4">
              Points Activity
            </h2>
            <ul className="divide-y divide-neutral-100 text-sm">
              {ledger.map((l) => (
                <li key={l.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="capitalize">{l.reason}</div>
                    <div className="text-xs text-neutral-500">
                      {new Date(l.created_at).toLocaleString()}
                      {l.order_id ? ` • Order #${l.order_id}` : ""}
                    </div>
                  </div>
                  <div
                    className={`tabular-nums font-medium ${l.delta > 0 ? "text-emerald-600" : "text-rose-600"}`}
                  >
                    {l.delta > 0 ? `+${l.delta}` : l.delta} pts
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4">
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-pink-100 mb-1">
        {icon}
        {label}
      </div>
      <div className="text-2xl font-light tabular-nums">{value}</div>
    </div>
  );
}
function Input({ icon, label, value, onChange, type = "text" }: any) {
  return (
    <label className="block">
      <span className="text-[11px] uppercase tracking-widest text-neutral-500 mb-1 flex items-center gap-1.5">
        {icon}
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full text-base pb-2 bg-transparent border-b border-neutral-200 outline-none focus:border-black transition-colors"
      />
    </label>
  );
}
