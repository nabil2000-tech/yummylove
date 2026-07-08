import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export function usePoints() {
  const { user } = useAuth();
  const [points, setPoints] = useState(0);
  const [lifetime, setLifetime] = useState(0);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setPoints(0);
      setLifetime(0);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from("profiles")
      .select("points, lifetime_points")
      .eq("id", user.id)
      .maybeSingle();
    setPoints(data?.points || 0);
    setLifetime(data?.lifetime_points || 0);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const h = () => refresh();
    window.addEventListener("points:change", h);
    return () => window.removeEventListener("points:change", h);
  }, [refresh]);

  return { points, lifetime, loading, refresh };
}

export function notifyPointsChange() {
  window.dispatchEvent(new Event("points:change"));
}
