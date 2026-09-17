-- =========================================================
-- 1. CONFIGURABLE REACTIONS
-- =========================================================
CREATE TABLE IF NOT EXISTS public.reaction_types (
  code text PRIMARY KEY,
  label text NOT NULL,
  emoji text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);
GRANT SELECT ON public.reaction_types TO anon, authenticated;
GRANT ALL ON public.reaction_types TO service_role;
ALTER TABLE public.reaction_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reaction types readable" ON public.reaction_types FOR SELECT USING (true);
CREATE POLICY "platform admins manage reaction types" ON public.reaction_types FOR ALL TO authenticated
  USING (public.is_platform_admin(auth.uid())) WITH CHECK (public.is_platform_admin(auth.uid()));

INSERT INTO public.reaction_types (code, label, emoji, sort_order) VALUES
  ('like','Like','👍',1),
  ('love','Love','❤️',2),
  ('amen','Amen','🙏',3),
  ('support','Support','🤝',4),
  ('haha','Haha','😄',5),
  ('wow','Wow','😮',6),
  ('sad','Sad','😢',7)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.post_reactions (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'like' REFERENCES public.reaction_types(code),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.post_reactions TO authenticated;
GRANT ALL ON public.post_reactions TO service_role;
ALTER TABLE public.post_reactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reactions readable by authenticated" ON public.post_reactions FOR SELECT TO authenticated USING (true);
CREATE POLICY "users react as themselves" ON public.post_reactions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users change own reaction" ON public.post_reactions FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users remove own reaction" ON public.post_reactions FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- keep historical likes
INSERT INTO public.post_reactions (post_id, user_id, type, created_at)
SELECT post_id, user_id, 'like', created_at FROM public.post_likes
ON CONFLICT DO NOTHING;

-- notify the post author on a new reaction (mirrors notify_on_like)
CREATE OR REPLACE FUNCTION public.notify_on_reaction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  SELECT author_id INTO target FROM public.posts WHERE id = NEW.post_id;
  IF target IS NOT NULL AND target <> NEW.user_id THEN
    INSERT INTO public.notifications (user_id, kind, actor_id, entity_id, data)
    VALUES (target, 'reaction', NEW.user_id, NEW.post_id, jsonb_build_object('type', NEW.type));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_on_reaction ON public.post_reactions;
CREATE TRIGGER trg_notify_on_reaction AFTER INSERT ON public.post_reactions
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_reaction();

-- =========================================================
-- 2. POST MANAGEMENT (edit / audience / comments toggle)
-- =========================================================
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS comments_enabled boolean NOT NULL DEFAULT true;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='posts' AND policyname='authors and moderators update posts') THEN
    CREATE POLICY "authors and moderators update posts" ON public.posts FOR UPDATE TO authenticated
      USING (auth.uid() = author_id OR public.is_platform_admin(auth.uid())
             OR (org_id IS NOT NULL AND public.org_user_role(org_id, auth.uid()) IN ('admin','moderator')))
      WITH CHECK (auth.uid() = author_id OR public.is_platform_admin(auth.uid())
             OR (org_id IS NOT NULL AND public.org_user_role(org_id, auth.uid()) IN ('admin','moderator')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='posts' AND policyname='authors and moderators delete posts') THEN
    CREATE POLICY "authors and moderators delete posts" ON public.posts FOR DELETE TO authenticated
      USING (auth.uid() = author_id OR public.is_platform_admin(auth.uid())
             OR (org_id IS NOT NULL AND public.org_user_role(org_id, auth.uid()) IN ('admin','moderator')));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.mark_post_edited()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.content IS DISTINCT FROM OLD.content THEN NEW.edited_at = now(); END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_mark_post_edited ON public.posts;
CREATE TRIGGER trg_mark_post_edited BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.mark_post_edited();

-- comments blocked when the author turned them off
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='post_comments' AND policyname='comments require open post') THEN
    CREATE POLICY "comments require open post" ON public.post_comments AS RESTRICTIVE FOR INSERT TO authenticated
      WITH CHECK (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.comments_enabled));
  END IF;
END $$;

-- =========================================================
-- 3. PROFILE: COUNTRY + PHONE
-- =========================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS phone_public boolean NOT NULL DEFAULT false;

-- normalized phone lookup, never publicly readable
CREATE TABLE IF NOT EXISTS public.user_phones (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_e164 text NOT NULL UNIQUE,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_phones TO authenticated;
GRANT ALL ON public.user_phones TO service_role;
ALTER TABLE public.user_phones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own phone readable" ON public.user_phones FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own phone writable" ON public.user_phones FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own phone updatable" ON public.user_phones FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own phone deletable" ON public.user_phones FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- resolve any identifier (username / email / phone) to a sign-in email
CREATE OR REPLACE FUNCTION public.email_for_identifier(_identifier text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE ident text := trim(_identifier); result text; digits text;
BEGIN
  IF ident = '' THEN RETURN NULL; END IF;
  IF position('@' in ident) > 0 THEN
    SELECT u.email INTO result FROM auth.users u WHERE lower(u.email) = lower(ident) LIMIT 1;
    RETURN result;
  END IF;
  digits := regexp_replace(ident, '[^0-9+]', '', 'g');
  IF digits ~ '^\+?[0-9]{7,15}$' THEN
    SELECT u.email INTO result
    FROM public.user_phones p JOIN auth.users u ON u.id = p.user_id
    WHERE p.phone_e164 = CASE WHEN left(digits,1) = '+' THEN digits ELSE '+' || digits END
    LIMIT 1;
    IF result IS NOT NULL THEN RETURN result; END IF;
  END IF;
  RETURN public.email_for_username(ident);
END $$;
GRANT EXECUTE ON FUNCTION public.email_for_identifier(text) TO anon, authenticated;

-- =========================================================
-- 4. HYMNAL SCALE-UP
-- =========================================================
ALTER TABLE public.hymn_collections
  ADD COLUMN IF NOT EXISTS source_name text,
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS license_note text;
ALTER TABLE public.hymns
  ADD COLUMN IF NOT EXISTS theme text,
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS has_lyrics boolean NOT NULL DEFAULT true;

UPDATE public.hymns SET has_lyrics = (coalesce(btrim(lyrics),'') <> '');
CREATE UNIQUE INDEX IF NOT EXISTS hymns_collection_number_key ON public.hymns (collection_id, number);
CREATE INDEX IF NOT EXISTS hymns_title_idx ON public.hymns (lower(title));
CREATE INDEX IF NOT EXISTS hymns_theme_idx ON public.hymns (theme);

CREATE TABLE IF NOT EXISTS public.hymn_recent (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hymn_id uuid NOT NULL REFERENCES public.hymns(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, hymn_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hymn_recent TO authenticated;
GRANT ALL ON public.hymn_recent TO service_role;
ALTER TABLE public.hymn_recent ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own hymn history" ON public.hymn_recent FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- =========================================================
-- 5. LIVE STREAMING
-- =========================================================
CREATE TABLE IF NOT EXISTS public.livestreams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  posted_as_org boolean NOT NULL DEFAULT false,
  event_id uuid REFERENCES public.org_events(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  cover_url text,
  provider text NOT NULL DEFAULT 'daily',
  room_name text NOT NULL UNIQUE,
  room_url text,
  status text NOT NULL DEFAULT 'scheduled',
  visibility text NOT NULL DEFAULT 'public',
  chat_enabled boolean NOT NULL DEFAULT true,
  scheduled_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  peak_viewers int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS livestreams_status_idx ON public.livestreams (status, started_at DESC);
CREATE INDEX IF NOT EXISTS livestreams_event_idx ON public.livestreams (event_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.livestreams TO authenticated;
GRANT SELECT ON public.livestreams TO anon;
GRANT ALL ON public.livestreams TO service_role;
ALTER TABLE public.livestreams ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_manage_stream(_stream uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.livestreams s
    WHERE s.id = _stream AND (
      s.host_id = _user
      OR public.is_platform_admin(_user)
      OR (s.org_id IS NOT NULL AND public.org_user_role(s.org_id, _user) IN ('admin','moderator'))
    )
  )
$$;
GRANT EXECUTE ON FUNCTION public.can_manage_stream(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_view_stream(_stream uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.livestreams s
    WHERE s.id = _stream AND (
      s.visibility = 'public'
      OR s.host_id = _user
      OR (s.visibility = 'members' AND s.org_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM public.organization_members m WHERE m.org_id = s.org_id AND m.user_id = _user))
      OR public.is_platform_admin(_user)
    )
  )
$$;
GRANT EXECUTE ON FUNCTION public.can_view_stream(uuid, uuid) TO authenticated;

CREATE POLICY "public streams readable" ON public.livestreams FOR SELECT USING (visibility = 'public');
CREATE POLICY "restricted streams readable by audience" ON public.livestreams FOR SELECT TO authenticated
  USING (public.can_view_stream(id, auth.uid()));
CREATE POLICY "authorized hosts create streams" ON public.livestreams FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = host_id AND (
      org_id IS NULL
      OR public.org_user_role(org_id, auth.uid()) IN ('admin','moderator')
      OR public.is_platform_admin(auth.uid())
    )
  );
CREATE POLICY "hosts manage streams" ON public.livestreams FOR UPDATE TO authenticated
  USING (public.can_manage_stream(id, auth.uid())) WITH CHECK (public.can_manage_stream(id, auth.uid()));
CREATE POLICY "hosts delete streams" ON public.livestreams FOR DELETE TO authenticated
  USING (public.can_manage_stream(id, auth.uid()));

DROP TRIGGER IF EXISTS trg_livestreams_updated ON public.livestreams;
CREATE TRIGGER trg_livestreams_updated BEFORE UPDATE ON public.livestreams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.live_viewers (
  stream_id uuid NOT NULL REFERENCES public.livestreams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (stream_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_viewers TO authenticated;
GRANT ALL ON public.live_viewers TO service_role;
ALTER TABLE public.live_viewers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "viewers readable" ON public.live_viewers FOR SELECT TO authenticated USING (public.can_view_stream(stream_id, auth.uid()));
CREATE POLICY "own viewer row" ON public.live_viewers FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND public.can_view_stream(stream_id, auth.uid()));
CREATE POLICY "own viewer heartbeat" ON public.live_viewers FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "leave stream" ON public.live_viewers FOR DELETE TO authenticated USING (auth.uid() = user_id OR public.can_manage_stream(stream_id, auth.uid()));

CREATE TABLE IF NOT EXISTS public.live_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.livestreams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS live_messages_stream_idx ON public.live_messages (stream_id, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_messages TO authenticated;
GRANT ALL ON public.live_messages TO service_role;
ALTER TABLE public.live_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "live chat readable" ON public.live_messages FOR SELECT TO authenticated
  USING (public.can_view_stream(stream_id, auth.uid()) AND (NOT hidden OR public.can_manage_stream(stream_id, auth.uid())));
CREATE POLICY "live chat writable" ON public.live_messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.can_view_stream(stream_id, auth.uid())
              AND EXISTS (SELECT 1 FROM public.livestreams s WHERE s.id = stream_id AND s.chat_enabled));
CREATE POLICY "moderators hide live chat" ON public.live_messages FOR UPDATE TO authenticated
  USING (public.can_manage_stream(stream_id, auth.uid())) WITH CHECK (public.can_manage_stream(stream_id, auth.uid()));
CREATE POLICY "delete own or moderated live chat" ON public.live_messages FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.can_manage_stream(stream_id, auth.uid()));

CREATE TABLE IF NOT EXISTS public.live_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.livestreams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'love',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS live_reactions_stream_idx ON public.live_reactions (stream_id);
GRANT SELECT, INSERT, DELETE ON public.live_reactions TO authenticated;
GRANT ALL ON public.live_reactions TO service_role;
ALTER TABLE public.live_reactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "live reactions readable" ON public.live_reactions FOR SELECT TO authenticated USING (public.can_view_stream(stream_id, auth.uid()));
CREATE POLICY "live reactions writable" ON public.live_reactions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.can_view_stream(stream_id, auth.uid()));
CREATE POLICY "live reactions removable" ON public.live_reactions FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.can_manage_stream(stream_id, auth.uid()));

-- =========================================================
-- 6. MODERATION: REPORTS + BLOCKS
-- =========================================================
CREATE TABLE IF NOT EXISTS public.content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  reason text NOT NULL,
  detail text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.content_reports TO authenticated;
GRANT ALL ON public.content_reports TO service_role;
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "report own view" ON public.content_reports FOR SELECT TO authenticated
  USING (auth.uid() = reporter_id OR public.is_platform_admin(auth.uid()));
CREATE POLICY "anyone reports" ON public.content_reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "admins resolve reports" ON public.content_reports FOR UPDATE TO authenticated
  USING (public.is_platform_admin(auth.uid())) WITH CHECK (public.is_platform_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);
GRANT SELECT, INSERT, DELETE ON public.user_blocks TO authenticated;
GRANT ALL ON public.user_blocks TO service_role;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own blocks" ON public.user_blocks FOR SELECT TO authenticated USING (auth.uid() = blocker_id);
CREATE POLICY "create own blocks" ON public.user_blocks FOR INSERT TO authenticated WITH CHECK (auth.uid() = blocker_id AND blocker_id <> blocked_id);
CREATE POLICY "remove own blocks" ON public.user_blocks FOR DELETE TO authenticated USING (auth.uid() = blocker_id);

-- realtime for live surfaces
ALTER PUBLICATION supabase_realtime ADD TABLE public.livestreams;
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_reactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.post_reactions;