
-- Drop insecure is_admin column & policy re-add without it. Keep column for backward-compat but block writes.
CREATE OR REPLACE FUNCTION public.prevent_admin_self_grant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.is_admin IS DISTINCT FROM OLD.is_admin AND NOT public.is_admin(auth.uid()) THEN
    NEW.is_admin := OLD.is_admin;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.is_admin = true AND NOT public.is_admin(auth.uid()) THEN
    NEW.is_admin := false;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS profiles_no_self_admin ON public.profiles;
CREATE TRIGGER profiles_no_self_admin BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_admin_self_grant();

-- Super-admin bootstrap: if calling user's email matches, insert admin role + set profile flag.
CREATE OR REPLACE FUNCTION public.bootstrap_super_admin()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  em text;
BEGIN
  IF uid IS NULL THEN RETURN false; END IF;
  SELECT email INTO em FROM auth.users WHERE id = uid;
  IF em IS NULL THEN RETURN false; END IF;
  IF lower(em) <> lower('yummyproductslb@gmail.com') THEN
    RETURN public.is_admin(uid);
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (uid, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  UPDATE public.profiles SET is_admin = true WHERE id = uid;
  INSERT INTO public.profiles (id, email, is_admin) VALUES (uid, em, true)
    ON CONFLICT (id) DO UPDATE SET is_admin = true;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.bootstrap_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bootstrap_super_admin() TO authenticated;
