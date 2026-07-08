import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Icons } from "@/components/icons";
import { Eye, EyeOff, Mail, Lock, User, ShieldCheck, Sparkles } from "lucide-react";

export default function Login() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState<"email" | null>(null);
  const nav = useNavigate();
  const location = useLocation();

  const redirectTo = (location.state as { from?: string } | null)?.from || "/";

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading("email");

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } },
        });
        if (error) throw error;
        // Auto-confirm is enabled, so signUp returns a session and we can proceed.
        if (data.session) {
          if (data.user) {
            await supabase
              .from("profiles")
              .upsert({ id: data.user.id, email, full_name: name || null }, { onConflict: "id" });
          }
          toast.success("Account created!");
          nav(redirectTo);
        } else {
          // Fallback: try immediate sign-in
          const { error: siErr } = await supabase.auth.signInWithPassword({ email, password });
          if (siErr) throw siErr;
          nav(redirectTo);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        nav(redirectTo);
      }
    } catch (err: any) {
      toast.error(err.message || "An unexpected error occurred");
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4 sm:p-6 font-sans relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 bg-pink-100/40 rounded-full blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-16 w-80 h-80 bg-pink-50 rounded-full blur-3xl" />

      <div className="w-full max-w-[440px] relative">
        <div className="bg-white p-8 sm:p-10 rounded-[2rem] border border-gray-100 shadow-[0_20px_60px_rgba(0,0,0,0.06)]">
          <div className="text-center mb-8 sm:mb-10">
            <div className="w-14 h-14 bg-pink-50 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm">
              <div className="w-6 h-6 bg-pink-600 rounded-lg animate-pulse" />
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-gray-900 tracking-tight">
              {mode === "signin" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="text-gray-500 mt-2 text-sm px-2">
              {mode === "signin"
                ? "Enter your credentials to access your portal"
                : "Get started with your new account today"}
            </p>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {mode === "signup" && (
              <div className="relative group">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-gray-400" />
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-2xl border border-gray-200 pl-11 pr-5 py-4 bg-gray-50/50 focus:bg-white transition-all focus:ring-4 focus:ring-pink-500/10 focus:border-pink-500 outline-none text-sm placeholder:text-gray-400"
                  autoComplete="name"
                />
              </div>
            )}

            <div className="relative group">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-gray-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-2xl border border-gray-200 pl-11 pr-5 py-4 bg-gray-50/50 focus:bg-white transition-all focus:ring-4 focus:ring-pink-500/10 focus:border-pink-500 outline-none text-sm placeholder:text-gray-400"
                autoComplete="email"
              />
            </div>

            <div className="relative group">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-gray-400" />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-2xl border border-gray-200 pl-11 pr-12 py-4 bg-gray-50/50 focus:bg-white transition-all focus:ring-4 focus:ring-pink-500/10 focus:border-pink-500 outline-none text-sm placeholder:text-gray-400"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-pink-500 transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="w-4.5 h-4.5" />
                ) : (
                  <Eye className="w-4.5 h-4.5" />
                )}
              </button>
            </div>

            <button
              disabled={!!loading}
              className="w-full bg-gray-900 hover:bg-black text-white rounded-2xl py-4 font-semibold transition-all shadow-xl hover:shadow-2xl hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-50 disabled:translate-y-0 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading === "email" ? (
                <>
                  <Icons.spinner className="animate-spin w-4 h-4" />
                  Authenticating...
                </>
              ) : mode === "signin" ? (
                "Sign in"
              ) : (
                "Create account"
              )}
            </button>
          </form>

          <p className="text-center text-sm mt-8 text-gray-500">
            {mode === "signin" ? "Don't have an account?" : "Already have an account?"}{" "}
            <button
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              className="text-pink-600 font-bold hover:text-pink-700 transition-colors underline-offset-4 hover:underline"
            >
              {mode === "signin" ? "Create one" : "Sign in"}
            </button>
          </p>
        </div>

        <div className="flex items-center justify-center gap-5 mt-6 text-[11px] text-gray-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-pink-500" /> Secure sign-in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-pink-500" /> Earn points from day one
          </span>
        </div>
      </div>
    </div>
  );
}
