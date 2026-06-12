
-- Add username column to profiles for username-based sign-in
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username text;

-- Backfill any null usernames from display_name (lowercased, alphanum + underscore)
UPDATE public.profiles
SET username = lower(regexp_replace(coalesce(display_name, 'user'), '[^a-zA-Z0-9_]', '', 'g')) || '_' || substr(id::text, 1, 6)
WHERE username IS NULL;

ALTER TABLE public.profiles ALTER COLUMN username SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_idx ON public.profiles (lower(username));

-- Replace handle_new_user trigger to store username from signup metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uname text;
  dname text;
BEGIN
  uname := lower(coalesce(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)));
  uname := regexp_replace(uname, '[^a-z0-9_]', '', 'g');
  IF uname = '' THEN uname := 'user_' || substr(NEW.id::text, 1, 8); END IF;
  -- ensure unique
  IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = uname) THEN
    uname := uname || '_' || substr(NEW.id::text, 1, 6);
  END IF;
  dname := coalesce(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1));
  INSERT INTO public.profiles (id, display_name, username)
  VALUES (NEW.id, dname, uname);
  RETURN NEW;
END;
$$;

-- Ensure trigger exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Security-definer RPC to map username -> email (for username login)
CREATE OR REPLACE FUNCTION public.email_for_username(_username text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  uid uuid;
  em text;
BEGIN
  SELECT id INTO uid FROM public.profiles WHERE lower(username) = lower(_username) LIMIT 1;
  IF uid IS NULL THEN RETURN NULL; END IF;
  SELECT email INTO em FROM auth.users WHERE id = uid;
  RETURN em;
END;
$$;

GRANT EXECUTE ON FUNCTION public.email_for_username(text) TO anon, authenticated;

-- Username availability check
CREATE OR REPLACE FUNCTION public.username_available(_username text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = lower(_username));
$$;

GRANT EXECUTE ON FUNCTION public.username_available(text) TO anon, authenticated;
