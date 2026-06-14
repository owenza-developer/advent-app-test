
-- Group invites
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS members_can_invite boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.group_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invitee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  UNIQUE (group_id, invitee_id, status)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.group_invites TO authenticated;
GRANT ALL ON public.group_invites TO service_role;
ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.group_role(_group uuid, _user uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT role FROM public.group_members WHERE group_id=_group AND user_id=_user LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.group_role(uuid, uuid) TO authenticated;

CREATE POLICY gi_select_own ON public.group_invites FOR SELECT TO authenticated
  USING (invitee_id = auth.uid() OR inviter_id = auth.uid() OR public.group_role(group_id, auth.uid()) IN ('owner','admin'));
CREATE POLICY gi_insert_invite ON public.group_invites FOR INSERT TO authenticated
  WITH CHECK (
    inviter_id = auth.uid() AND public.is_group_member(group_id, auth.uid())
    AND (public.group_role(group_id, auth.uid()) IN ('owner','admin')
         OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id=group_id AND g.members_can_invite))
  );
CREATE POLICY gi_update_parties ON public.group_invites FOR UPDATE TO authenticated
  USING (invitee_id = auth.uid() OR inviter_id = auth.uid() OR public.group_role(group_id, auth.uid()) IN ('owner','admin'))
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.accept_group_invite(_invite uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); gid uuid; cid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  SELECT group_id INTO gid FROM public.group_invites WHERE id=_invite AND invitee_id=me AND status='pending';
  IF gid IS NULL THEN RAISE EXCEPTION 'invite not found'; END IF;
  INSERT INTO public.group_members(group_id, user_id, role) VALUES (gid, me, 'member') ON CONFLICT DO NOTHING;
  SELECT id INTO cid FROM public.conversations WHERE group_id=gid LIMIT 1;
  IF cid IS NOT NULL THEN
    INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me) ON CONFLICT DO NOTHING;
  END IF;
  UPDATE public.group_invites SET status='accepted', decided_at=now() WHERE id=_invite;
  RETURN gid;
END $$;
GRANT EXECUTE ON FUNCTION public.accept_group_invite(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.decline_group_invite(_invite uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN UPDATE public.group_invites SET status='declined', decided_at=now()
  WHERE id=_invite AND invitee_id=auth.uid() AND status='pending'; END $$;
GRANT EXECUTE ON FUNCTION public.decline_group_invite(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_group_role(_group uuid, _user uuid, _role text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE my_role text;
BEGIN
  my_role := public.group_role(_group, auth.uid());
  IF my_role NOT IN ('owner','admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _role NOT IN ('admin','member') THEN RAISE EXCEPTION 'invalid role'; END IF;
  UPDATE public.group_members SET role=_role WHERE group_id=_group AND user_id=_user;
END $$;
GRANT EXECUTE ON FUNCTION public.set_group_role(uuid, uuid, text) TO authenticated;

-- Stories audio
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS audio_url text;

-- Posts: department + org + announcement
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_posts_department_id ON public.posts(department_id);

-- Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  entity_id uuid,
  data jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY notif_select_own ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY notif_update_own ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY notif_delete_own ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS idx_notif_user_unread ON public.notifications(user_id, read_at, created_at DESC);
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

CREATE OR REPLACE FUNCTION public.notify_on_like() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE author uuid;
BEGIN
  SELECT author_id INTO author FROM public.posts WHERE id = NEW.post_id;
  IF author IS NOT NULL AND author <> NEW.user_id THEN
    INSERT INTO public.notifications(user_id, kind, actor_id, entity_id) VALUES (author, 'like', NEW.user_id, NEW.post_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_like ON public.post_likes;
CREATE TRIGGER trg_notify_like AFTER INSERT ON public.post_likes FOR EACH ROW EXECUTE FUNCTION public.notify_on_like();

CREATE OR REPLACE FUNCTION public.notify_on_comment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE author uuid;
BEGIN
  SELECT author_id INTO author FROM public.posts WHERE id = NEW.post_id;
  IF author IS NOT NULL AND author <> NEW.author_id THEN
    INSERT INTO public.notifications(user_id, kind, actor_id, entity_id) VALUES (author, 'comment', NEW.author_id, NEW.post_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_comment ON public.post_comments;
CREATE TRIGGER trg_notify_comment AFTER INSERT ON public.post_comments FOR EACH ROW EXECUTE FUNCTION public.notify_on_comment();

CREATE OR REPLACE FUNCTION public.notify_on_follow() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.target_type='user' AND NEW.target_id <> NEW.follower_id THEN
    INSERT INTO public.notifications(user_id, kind, actor_id) VALUES (NEW.target_id, 'follow', NEW.follower_id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_follow ON public.follows;
CREATE TRIGGER trg_notify_follow AFTER INSERT ON public.follows FOR EACH ROW EXECUTE FUNCTION public.notify_on_follow();

CREATE OR REPLACE FUNCTION public.notify_on_invite() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status='pending' THEN
    INSERT INTO public.notifications(user_id, kind, actor_id, entity_id, data)
    VALUES (NEW.invitee_id, 'group_invite', NEW.inviter_id, NEW.id, jsonb_build_object('group_id', NEW.group_id));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_invite ON public.group_invites;
CREATE TRIGGER trg_notify_invite AFTER INSERT ON public.group_invites FOR EACH ROW EXECUTE FUNCTION public.notify_on_invite();

-- Organizations
DO $$ BEGIN CREATE TYPE public.org_kind AS ENUM ('church','department','district','conference','organization');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.org_role_enum AS ENUM ('admin','moderator','member');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.org_kind NOT NULL DEFAULT 'organization',
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  avatar_url text,
  cover_url text,
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  privacy text NOT NULL DEFAULT 'public' CHECK (privacy IN ('public','private')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organizations TO authenticated;
GRANT SELECT ON public.organizations TO anon;
GRANT ALL ON public.organizations TO service_role;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY org_select_all ON public.organizations FOR SELECT USING (true);
CREATE POLICY org_insert_own ON public.organizations FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);

CREATE TABLE IF NOT EXISTS public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.org_role_enum NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organization_members TO authenticated;
GRANT ALL ON public.organization_members TO service_role;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.org_user_role(_org uuid, _user uuid)
RETURNS public.org_role_enum LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT role FROM public.organization_members WHERE org_id=_org AND user_id=_user LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.org_user_role(uuid, uuid) TO authenticated;

CREATE POLICY org_update_admin ON public.organizations FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id OR public.org_user_role(id, auth.uid()) IN ('admin','moderator'));

CREATE POLICY om_select_visible ON public.organization_members FOR SELECT TO authenticated USING (true);
CREATE POLICY om_insert_self ON public.organization_members FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY om_update_admin ON public.organization_members FOR UPDATE TO authenticated
  USING (public.org_user_role(org_id, auth.uid()) IN ('admin','moderator'));
CREATE POLICY om_delete_self_or_admin ON public.organization_members FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.org_user_role(org_id, auth.uid()) = 'admin');

CREATE TABLE IF NOT EXISTS public.join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (org_id, user_id, status)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.join_requests TO authenticated;
GRANT ALL ON public.join_requests TO service_role;
ALTER TABLE public.join_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY jr_select_self_or_admin ON public.join_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.org_user_role(org_id, auth.uid()) IN ('admin','moderator'));
CREATE POLICY jr_insert_self ON public.join_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY jr_update_admin ON public.join_requests FOR UPDATE TO authenticated
  USING (public.org_user_role(org_id, auth.uid()) IN ('admin','moderator'));

CREATE OR REPLACE FUNCTION public.approve_join_request(_req uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rec record;
BEGIN
  SELECT * INTO rec FROM public.join_requests WHERE id=_req AND status='pending';
  IF rec IS NULL THEN RAISE EXCEPTION 'not found'; END IF;
  IF public.org_user_role(rec.org_id, auth.uid()) NOT IN ('admin','moderator') THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO public.organization_members(org_id, user_id) VALUES (rec.org_id, rec.user_id) ON CONFLICT DO NOTHING;
  UPDATE public.join_requests SET status='approved', decided_at=now(), decided_by=auth.uid() WHERE id=_req;
END $$;
GRANT EXECUTE ON FUNCTION public.approve_join_request(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_organization(_kind text, _name text, _slug text, _description text, _privacy text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); oid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  INSERT INTO public.organizations(kind, name, slug, description, owner_id, privacy)
    VALUES (_kind::public.org_kind, _name, lower(_slug), _description, me, coalesce(_privacy,'public'))
    RETURNING id INTO oid;
  INSERT INTO public.organization_members(org_id, user_id, role) VALUES (oid, me, 'admin');
  RETURN oid;
END $$;
GRANT EXECUTE ON FUNCTION public.create_organization(text,text,text,text,text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.org_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  location text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_events TO authenticated;
GRANT ALL ON public.org_events TO service_role;
ALTER TABLE public.org_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY oe_select_all ON public.org_events FOR SELECT USING (true);
CREATE POLICY oe_write_admin ON public.org_events FOR ALL TO authenticated
  USING (public.org_user_role(org_id, auth.uid()) IN ('admin','moderator'))
  WITH CHECK (public.org_user_role(org_id, auth.uid()) IN ('admin','moderator'));

ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS is_announcement boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_posts_org_id ON public.posts(org_id);

-- Monetization scaffold
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  code text PRIMARY KEY,
  name text NOT NULL,
  price_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'KES',
  features jsonb NOT NULL DEFAULT '{}'::jsonb
);
GRANT SELECT ON public.subscription_plans TO authenticated, anon;
GRANT ALL ON public.subscription_plans TO service_role;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY sp_select_all ON public.subscription_plans FOR SELECT USING (true);
INSERT INTO public.subscription_plans(code, name, price_cents, features) VALUES
  ('free','Free',0,'{"storage_mb":500,"analytics":false}'::jsonb),
  ('pro','Pro',99900,'{"storage_mb":10000,"analytics":true}'::jsonb),
  ('enterprise','Enterprise',499900,'{"storage_mb":100000,"analytics":true,"multi_admin":true}'::jsonb)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.organization_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_code text NOT NULL REFERENCES public.subscription_plans(code) DEFAULT 'free',
  status text NOT NULL DEFAULT 'active',
  current_period_end timestamptz,
  mpesa_till text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.organization_subscriptions TO authenticated;
GRANT ALL ON public.organization_subscriptions TO service_role;
ALTER TABLE public.organization_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY os_select_member ON public.organization_subscriptions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.organization_members m WHERE m.org_id=organization_subscriptions.org_id AND m.user_id=auth.uid()));

CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  amount_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'KES',
  provider text NOT NULL DEFAULT 'mpesa',
  status text NOT NULL DEFAULT 'pending',
  external_ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY pay_select_own ON public.payments FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (org_id IS NOT NULL AND public.org_user_role(org_id, auth.uid()) IN ('admin','moderator')));

-- Calls
CREATE TABLE IF NOT EXISTS public.call_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE,
  caller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('audio','video')),
  room_url text NOT NULL,
  status text NOT NULL DEFAULT 'ringing',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
GRANT SELECT, INSERT, UPDATE ON public.call_sessions TO authenticated;
GRANT ALL ON public.call_sessions TO service_role;
ALTER TABLE public.call_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY cs_select_member ON public.call_sessions FOR SELECT TO authenticated
  USING (conversation_id IS NULL OR public.is_conv_member(conversation_id, auth.uid()));
CREATE POLICY cs_insert_caller ON public.call_sessions FOR INSERT TO authenticated WITH CHECK (caller_id = auth.uid());
CREATE POLICY cs_update_member ON public.call_sessions FOR UPDATE TO authenticated
  USING (conversation_id IS NULL OR public.is_conv_member(conversation_id, auth.uid()));
ALTER PUBLICATION supabase_realtime ADD TABLE public.call_sessions;
