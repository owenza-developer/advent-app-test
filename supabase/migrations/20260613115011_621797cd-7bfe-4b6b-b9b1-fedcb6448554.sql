
-- ============== UPPERCASE org names ==============
CREATE OR REPLACE FUNCTION public.uppercase_name() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.name := UPPER(TRIM(NEW.name)); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS upper_conferences ON public.conferences;
CREATE TRIGGER upper_conferences BEFORE INSERT OR UPDATE ON public.conferences FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS upper_stations ON public.stations;
CREATE TRIGGER upper_stations BEFORE INSERT OR UPDATE ON public.stations FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS upper_districts ON public.districts;
CREATE TRIGGER upper_districts BEFORE INSERT OR UPDATE ON public.districts FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS upper_churches ON public.churches;
CREATE TRIGGER upper_churches BEFORE INSERT OR UPDATE ON public.churches FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();

UPDATE public.conferences SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.stations SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.districts SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.churches SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));

-- ============== GROUPS ==============
DO $$ BEGIN
  CREATE TYPE public.group_privacy AS ENUM ('public','private');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  privacy public.group_privacy NOT NULL DEFAULT 'public',
  cover_url text,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.groups TO authenticated;
GRANT ALL ON public.groups TO service_role;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(group_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.group_members TO authenticated;
GRANT ALL ON public.group_members TO service_role;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_group_member(_group uuid, _user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE group_id=_group AND user_id=_user);
$$;

CREATE POLICY "groups_select_public_or_member" ON public.groups FOR SELECT TO authenticated
  USING (privacy='public' OR public.is_group_member(id, auth.uid()));
CREATE POLICY "groups_insert_own" ON public.groups FOR INSERT TO authenticated WITH CHECK (auth.uid()=created_by);
CREATE POLICY "groups_update_creator" ON public.groups FOR UPDATE TO authenticated USING (auth.uid()=created_by);

CREATE POLICY "gm_select_visible" ON public.group_members FOR SELECT TO authenticated
  USING (public.is_group_member(group_id, auth.uid()) OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id=group_id AND g.privacy='public'));
CREATE POLICY "gm_insert_self" ON public.group_members FOR INSERT TO authenticated WITH CHECK (auth.uid()=user_id);
CREATE POLICY "gm_delete_self" ON public.group_members FOR DELETE TO authenticated USING (auth.uid()=user_id);

-- posts.group_id
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES public.groups(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS posts_group_id_idx ON public.posts(group_id);

-- ============== STORIES (24h) ==============
CREATE TABLE IF NOT EXISTS public.stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_kind text NOT NULL DEFAULT 'image',
  caption text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);
GRANT SELECT, INSERT, DELETE ON public.stories TO authenticated;
GRANT ALL ON public.stories TO service_role;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "stories_select_active" ON public.stories FOR SELECT TO authenticated USING (expires_at > now());
CREATE POLICY "stories_insert_own" ON public.stories FOR INSERT TO authenticated WITH CHECK (auth.uid()=author_id);
CREATE POLICY "stories_delete_own" ON public.stories FOR DELETE TO authenticated USING (auth.uid()=author_id);

-- ============== MESSAGING ==============
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'dm',
  title text,
  group_id uuid REFERENCES public.groups(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.conversation_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(conversation_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversation_members TO authenticated;
GRANT ALL ON public.conversation_members TO service_role;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_conv_member(_conv uuid, _user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversation_members WHERE conversation_id=_conv AND user_id=_user);
$$;

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text,
  attachment_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "conv_select_member" ON public.conversations FOR SELECT TO authenticated USING (public.is_conv_member(id, auth.uid()));
CREATE POLICY "conv_insert_own" ON public.conversations FOR INSERT TO authenticated WITH CHECK (auth.uid()=created_by);
CREATE POLICY "conv_update_member" ON public.conversations FOR UPDATE TO authenticated USING (public.is_conv_member(id, auth.uid()));

CREATE POLICY "cm_select_member" ON public.conversation_members FOR SELECT TO authenticated USING (public.is_conv_member(conversation_id, auth.uid()));
CREATE POLICY "cm_insert_self_or_creator" ON public.conversation_members FOR INSERT TO authenticated WITH CHECK (
  auth.uid()=user_id OR EXISTS (SELECT 1 FROM public.conversations c WHERE c.id=conversation_id AND c.created_by=auth.uid())
);
CREATE POLICY "cm_update_self" ON public.conversation_members FOR UPDATE TO authenticated USING (auth.uid()=user_id);

CREATE POLICY "msg_select_member" ON public.messages FOR SELECT TO authenticated USING (public.is_conv_member(conversation_id, auth.uid()));
CREATE POLICY "msg_insert_member" ON public.messages FOR INSERT TO authenticated WITH CHECK (auth.uid()=sender_id AND public.is_conv_member(conversation_id, auth.uid()));

CREATE INDEX IF NOT EXISTS messages_conv_created_idx ON public.messages(conversation_id, created_at DESC);

-- bump last_message_at
CREATE OR REPLACE FUNCTION public.bump_conv_last_message() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN UPDATE public.conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS messages_bump_conv ON public.messages;
CREATE TRIGGER messages_bump_conv AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.bump_conv_last_message();

-- start or reuse a DM
CREATE OR REPLACE FUNCTION public.start_dm(_other uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  me uuid := auth.uid();
  cid uuid;
BEGIN
  IF me IS NULL OR _other IS NULL OR me = _other THEN RAISE EXCEPTION 'invalid'; END IF;
  SELECT c.id INTO cid FROM public.conversations c
    WHERE c.kind='dm'
      AND EXISTS (SELECT 1 FROM public.conversation_members m WHERE m.conversation_id=c.id AND m.user_id=me)
      AND EXISTS (SELECT 1 FROM public.conversation_members m WHERE m.conversation_id=c.id AND m.user_id=_other)
      AND (SELECT count(*) FROM public.conversation_members m WHERE m.conversation_id=c.id) = 2
    LIMIT 1;
  IF cid IS NULL THEN
    INSERT INTO public.conversations(kind, created_by) VALUES ('dm', me) RETURNING id INTO cid;
    INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me), (cid, _other);
  END IF;
  RETURN cid;
END $$;

-- create group + add owner + create group conversation
CREATE OR REPLACE FUNCTION public.create_group(_name text, _slug text, _description text, _privacy text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); gid uuid; cid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  INSERT INTO public.groups(name, slug, description, privacy, created_by)
    VALUES (_name, lower(_slug), _description, _privacy::public.group_privacy, me)
    RETURNING id INTO gid;
  INSERT INTO public.group_members(group_id, user_id, role) VALUES (gid, me, 'owner');
  INSERT INTO public.conversations(kind, title, group_id, created_by) VALUES ('group', _name, gid, me) RETURNING id INTO cid;
  INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me);
  RETURN gid;
END $$;

-- join public group (also joins its chat)
CREATE OR REPLACE FUNCTION public.join_group(_group uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); cid uuid; priv public.group_privacy;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  SELECT privacy INTO priv FROM public.groups WHERE id=_group;
  IF priv <> 'public' THEN RAISE EXCEPTION 'invite only'; END IF;
  INSERT INTO public.group_members(group_id, user_id) VALUES (_group, me) ON CONFLICT DO NOTHING;
  SELECT id INTO cid FROM public.conversations WHERE group_id=_group LIMIT 1;
  IF cid IS NOT NULL THEN
    INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me) ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- Relax posts RLS for group posts: members of group can read
DROP POLICY IF EXISTS "posts_select_visible" ON public.posts;
CREATE POLICY "posts_select_visible" ON public.posts FOR SELECT TO authenticated USING (
  scope = 'public' OR author_id = auth.uid()
  OR (group_id IS NOT NULL AND public.is_group_member(group_id, auth.uid()))
  OR (scope = 'church' AND EXISTS (SELECT 1 FROM public.user_memberships um WHERE um.user_id=auth.uid() AND um.church_id=posts.church_id))
  OR (scope = 'department' AND EXISTS (SELECT 1 FROM public.user_departments ud WHERE ud.user_id=auth.uid() AND ud.department_id=posts.department_id))
);

-- realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.stories;
