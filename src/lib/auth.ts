import { useEffect, useState, useCallback } from "react";
import { supabase } from "./supabase";
import type { User } from "@supabase/supabase-js";
import { ADMIN_EMAIL } from "./admin-credentials";

/**
 * Auth hook — uses secure `user_roles`/`has_role` via the `bootstrap_super_admin`
 * RPC. `profiles.is_admin` is a protected mirror (writes blocked by trigger).
 */
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const resolveAdminStatus = useCallback(async (u: User | null): Promise<boolean> => {
    if (!u?.email) return false;
    try {
      // Server-side check: if super-admin email, promote; else return current role status.
      const { data, error } = await supabase.rpc("bootstrap_super_admin");
      if (error) {
        console.error("Auth: bootstrap_super_admin failed", error);
        return false;
      }
      return !!data;
    } catch (err) {
      console.error("Auth: Admin resolution failed", err);
      return false;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      const u = session?.user ?? null;
      setUser(u);
      resolveAdminStatus(u).then((v) => {
        if (isMounted) setIsAdmin(v);
      });
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!isMounted) return;
      const u = session?.user ?? null;
      setUser(u);
      resolveAdminStatus(u).then((v) => {
        if (!isMounted) return;
        setIsAdmin(v);
        setLoading(false);
      });
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [resolveAdminStatus]);

  const signUp = async (email: string, password: string, fullName?: string) => {
    const redirectUrl = typeof window !== "undefined" ? window.location.origin : "";
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: fullName ? { full_name: fullName } : undefined,
      },
    });
    if (error) return { success: false, error: error.message };
    if (data.user) {
      await supabase.from("profiles").upsert({ id: data.user.id, email }, { onConflict: "id" });
    }
    return { success: true, error: null };
  };

  const signInWithGoogle = async () => {
    // NOTE: Managed Google OAuth via Lovable Cloud requires the provider to be
    // enabled in backend settings. Kept using the standard client for simplicity.
    const redirectUrl = typeof window !== "undefined" ? window.location.origin : "";
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectUrl },
    });
    if (error) throw error;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setIsAdmin(false);
  };

  return {
    user,
    isAdmin,
    loading,
    signUp,
    signInWithGoogle,
    signOut,
    ADMIN_EMAIL,
    getUserOrders: async () => {
      if (!user) return { data: [], error: "Unauthorized" };
      return await supabase
        .from("orders")
        .select("id, created_at, total, status, items")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
    },
  };
}
