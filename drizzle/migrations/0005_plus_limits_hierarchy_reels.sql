-- Plus entitlement (admin-managed only)
CREATE TABLE public.user_plus (
  user_id uuid PRIMARY KEY,
  active_until timestamptz,
  granted_by uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_plus TO authenticated;
GRANT ALL ON public.user_plus TO service_role;
ALTER TABLE public.user_plus ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or admin read plus" ON public.user_plus FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_platform_admin(auth.uid()));

CREATE TABLE public.app_limits (
  key text PRIMARY KEY,
  value integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_limits TO authenticated, anon;
GRANT ALL ON public.app_limits TO service_role;
ALTER TABLE public.app_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone reads limits" ON public.app_limits FOR SELECT USING (true);
INSERT INTO public.app_limits(key, value) VALUES
 ('quiz_free', 10), ('quiz_plus', 50), ('ai_free', 15), ('ai_plus', 300)
ON CONFLICT DO NOTHING;

CREATE TABLE public.daily_usage (
  user_id uuid NOT NULL,
  kind text NOT NULL,
  day date NOT NULL,
  item_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, day, item_key)
);
GRANT SELECT ON public.daily_usage TO authenticated;
GRANT ALL ON public.daily_usage TO service_role;
ALTER TABLE public.daily_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own usage read" ON public.daily_usage FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.usage_day() RETURNS date LANGUAGE sql STABLE
AS $$ SELECT (now() AT TIME ZONE 'Africa/Nairobi')::date $$;

CREATE OR REPLACE FUNCTION public.is_plus(_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_plus WHERE user_id = _user AND (active_until IS NULL OR active_until > now()))
$$;

CREATE OR REPLACE FUNCTION public.usage_status(_kind text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _plus boolean; _limit int; _used int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _kind NOT IN ('quiz','ai') THEN RAISE EXCEPTION 'bad kind'; END IF;
  _plus := public.is_plus(_uid);
  SELECT value INTO _limit FROM public.app_limits WHERE key = _kind || CASE WHEN _plus THEN '_plus' ELSE '_free' END;
  SELECT count(*) INTO _used FROM public.daily_usage WHERE user_id = _uid AND kind = _kind AND day = public.usage_day();
  RETURN jsonb_build_object('plus', _plus, 'limit', _limit, 'used', _used,
    'remaining', greatest(_limit - _used, 0),
    'resets_at', ((public.usage_day() + 1)::timestamp AT TIME ZONE 'Africa/Nairobi'));
END $$;

-- Idempotent: the same item_key on the same day is only counted once.
CREATE OR REPLACE FUNCTION public.consume_usage(_kind text, _item_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _s jsonb; _uid uuid := auth.uid();
BEGIN
  _s := public.usage_status(_kind);
  IF EXISTS (SELECT 1 FROM public.daily_usage WHERE user_id=_uid AND kind=_kind AND day=public.usage_day() AND item_key=_item_key) THEN
    RETURN _s || jsonb_build_object('allowed', true);
  END IF;
  IF (_s->>'remaining')::int <= 0 THEN RETURN _s || jsonb_build_object('allowed', false); END IF;
  INSERT INTO public.daily_usage(user_id, kind, day, item_key) VALUES (_uid, _kind, public.usage_day(), left(_item_key, 200));
  RETURN public.usage_status(_kind) || jsonb_build_object('allowed', true);
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_limit(_key text, _value int)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF _value < 0 OR _value > 100000 THEN RAISE EXCEPTION 'Invalid value'; END IF;
  UPDATE public.app_limits SET value=_value, updated_at=now() WHERE key=_key;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_plus(_user uuid, _until timestamptz, _active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF _active THEN
    INSERT INTO public.user_plus(user_id, active_until, granted_by) VALUES (_user, _until, auth.uid())
    ON CONFLICT (user_id) DO UPDATE SET active_until=excluded.active_until, granted_by=excluded.granted_by, updated_at=now();
  ELSE
    DELETE FROM public.user_plus WHERE user_id = _user;
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION public.usage_status(text), public.consume_usage(text,text), public.is_plus(uuid),
  public.admin_set_limit(text,int), public.admin_set_plus(uuid,timestamptz,boolean) TO authenticated;

-- Simplified hierarchy: churches link straight to a conference
ALTER TABLE public.churches ADD COLUMN conference_id uuid REFERENCES public.conferences(id);
ALTER TABLE public.churches ADD COLUMN description text;
ALTER TABLE public.churches ADD COLUMN location text;
ALTER TABLE public.churches ADD COLUMN avatar_url text;
ALTER TABLE public.churches ADD COLUMN cover_url text;
ALTER TABLE public.churches ALTER COLUMN district_id DROP NOT NULL;
UPDATE public.churches c SET conference_id = s.conference_id
  FROM public.districts d JOIN public.stations s ON s.id = d.station_id WHERE d.id = c.district_id;
ALTER TABLE public.conferences ADD COLUMN description text;
ALTER TABLE public.conferences ADD COLUMN avatar_url text;
ALTER TABLE public.conferences ADD COLUMN cover_url text;
COMMENT ON COLUMN public.churches.district_id IS 'DEPRECATED for new churches: use conference_id';

CREATE TABLE public.org_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL CHECK (kind IN ('conference','church')),
  name text NOT NULL,
  conference_id uuid REFERENCES public.conferences(id),
  location text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid
);
GRANT SELECT, INSERT ON public.org_requests TO authenticated;
GRANT ALL ON public.org_requests TO service_role;
ALTER TABLE public.org_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or admin read requests" ON public.org_requests FOR SELECT TO authenticated
  USING (requester_id = auth.uid() OR public.is_platform_admin(auth.uid()));
CREATE POLICY "create own request" ON public.org_requests FOR INSERT TO authenticated
  WITH CHECK (requester_id = auth.uid() AND status = 'pending');

CREATE OR REPLACE FUNCTION public.decide_org_request(_req uuid, _approve boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.org_requests; _id uuid; _name text;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT * INTO r FROM public.org_requests WHERE id=_req AND status='pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  _name := upper(trim(r.name));
  IF _approve THEN
    IF r.kind = 'conference' THEN
      SELECT id INTO _id FROM public.conferences WHERE name=_name;
      IF _id IS NULL THEN INSERT INTO public.conferences(name, created_by) VALUES (_name, r.requester_id) RETURNING id INTO _id; END IF;
    ELSE
      SELECT id INTO _id FROM public.churches WHERE name=_name AND conference_id=r.conference_id;
      IF _id IS NULL THEN INSERT INTO public.churches(name, conference_id, location, created_by) VALUES (_name, r.conference_id, r.location, r.requester_id) RETURNING id INTO _id; END IF;
    END IF;
  END IF;
  UPDATE public.org_requests SET status = CASE WHEN _approve THEN 'approved' ELSE 'rejected' END, decided_at=now(), decided_by=auth.uid() WHERE id=_req;
  RETURN _id;
END $$;
GRANT EXECUTE ON FUNCTION public.decide_org_request(uuid, boolean) TO authenticated;

-- Reels interactivity
ALTER TABLE public.post_comments ADD COLUMN parent_id uuid REFERENCES public.post_comments(id) ON DELETE CASCADE;
ALTER TABLE public.posts ADD COLUMN view_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.posts ADD COLUMN cover_url text;
ALTER TABLE public.posts ADD COLUMN is_draft boolean NOT NULL DEFAULT false;
ALTER TABLE public.posts ADD COLUMN reel_meta jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE public.user_mutes (
  user_id uuid NOT NULL, muted_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, muted_id)
);
GRANT SELECT, INSERT, DELETE ON public.user_mutes TO authenticated;
GRANT ALL ON public.user_mutes TO service_role;
ALTER TABLE public.user_mutes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own mutes" ON public.user_mutes FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.not_interested (
  user_id uuid NOT NULL, post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
GRANT SELECT, INSERT, DELETE ON public.not_interested TO authenticated;
GRANT ALL ON public.not_interested TO service_role;
ALTER TABLE public.not_interested ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own not interested" ON public.not_interested FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.reel_views (
  user_id uuid NOT NULL, post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE, viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
GRANT SELECT ON public.reel_views TO authenticated;
GRANT ALL ON public.reel_views TO service_role;
ALTER TABLE public.reel_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own views" ON public.reel_views FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.record_reel_view(_post uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  INSERT INTO public.reel_views(user_id, post_id) VALUES (auth.uid(), _post) ON CONFLICT DO NOTHING;
  IF FOUND THEN UPDATE public.posts SET view_count = view_count + 1 WHERE id = _post; END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.record_reel_view(uuid) TO authenticated;