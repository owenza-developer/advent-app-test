-- Phase 3.1: messaging repair, story upgrades, hierarchy links, and duplicate cleanup

-- ---------- Organization hierarchy expansion ----------
DO $$ BEGIN
  ALTER TYPE public.org_kind ADD VALUE IF NOT EXISTS 'general_conference';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TYPE public.org_kind ADD VALUE IF NOT EXISTS 'union_conference';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TYPE public.post_scope ADD VALUE IF NOT EXISTS 'group';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS legacy_table text;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS legacy_id uuid;
CREATE INDEX IF NOT EXISTS organizations_parent_idx ON public.organizations(parent_id);
CREATE UNIQUE INDEX IF NOT EXISTS organizations_legacy_unique ON public.organizations(legacy_table, legacy_id) WHERE legacy_table IS NOT NULL AND legacy_id IS NOT NULL;

-- ---------- Normalize and merge duplicate legacy org rows ----------
CREATE OR REPLACE FUNCTION public.uppercase_name() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.name := UPPER(TRIM(NEW.name));
  RETURN NEW;
END $$;

DO $$
DECLARE r record; keep_id uuid; drop_ids uuid[];
BEGIN
  FOR r IN SELECT UPPER(TRIM(name)) AS norm, array_agg(id ORDER BY created_at, id) AS ids FROM public.conferences GROUP BY UPPER(TRIM(name)) HAVING count(*) > 1 LOOP
    keep_id := r.ids[1]; drop_ids := r.ids[2:array_length(r.ids, 1)];
    UPDATE public.stations SET conference_id = keep_id WHERE conference_id = ANY(drop_ids);
    UPDATE public.user_memberships SET conference_id = keep_id WHERE conference_id = ANY(drop_ids);
    DELETE FROM public.conferences WHERE id = ANY(drop_ids);
  END LOOP;

  FOR r IN SELECT conference_id, UPPER(TRIM(name)) AS norm, array_agg(id ORDER BY created_at, id) AS ids FROM public.stations GROUP BY conference_id, UPPER(TRIM(name)) HAVING count(*) > 1 LOOP
    keep_id := r.ids[1]; drop_ids := r.ids[2:array_length(r.ids, 1)];
    UPDATE public.districts SET station_id = keep_id WHERE station_id = ANY(drop_ids);
    UPDATE public.user_memberships SET station_id = keep_id WHERE station_id = ANY(drop_ids);
    DELETE FROM public.stations WHERE id = ANY(drop_ids);
  END LOOP;

  FOR r IN SELECT station_id, UPPER(TRIM(name)) AS norm, array_agg(id ORDER BY created_at, id) AS ids FROM public.districts GROUP BY station_id, UPPER(TRIM(name)) HAVING count(*) > 1 LOOP
    keep_id := r.ids[1]; drop_ids := r.ids[2:array_length(r.ids, 1)];
    UPDATE public.churches SET district_id = keep_id WHERE district_id = ANY(drop_ids);
    UPDATE public.user_memberships SET district_id = keep_id WHERE district_id = ANY(drop_ids);
    DELETE FROM public.districts WHERE id = ANY(drop_ids);
  END LOOP;

  FOR r IN SELECT district_id, UPPER(TRIM(name)) AS norm, array_agg(id ORDER BY created_at, id) AS ids FROM public.churches GROUP BY district_id, UPPER(TRIM(name)) HAVING count(*) > 1 LOOP
    keep_id := r.ids[1]; drop_ids := r.ids[2:array_length(r.ids, 1)];
    UPDATE public.user_memberships SET church_id = keep_id WHERE church_id = ANY(drop_ids);
    UPDATE public.posts SET church_id = keep_id WHERE church_id = ANY(drop_ids);
    DELETE FROM public.churches WHERE id = ANY(drop_ids);
  END LOOP;

  FOR r IN SELECT UPPER(TRIM(name)) AS norm, array_agg(id ORDER BY created_at, id) AS ids FROM public.departments GROUP BY UPPER(TRIM(name)) HAVING count(*) > 1 LOOP
    keep_id := r.ids[1]; drop_ids := r.ids[2:array_length(r.ids, 1)];
    UPDATE public.user_departments SET department_id = keep_id WHERE department_id = ANY(drop_ids);
    UPDATE public.posts SET department_id = keep_id WHERE department_id = ANY(drop_ids);
    DELETE FROM public.departments WHERE id = ANY(drop_ids);
  END LOOP;
END $$;

UPDATE public.conferences SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.stations SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.districts SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.churches SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.departments SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));

DROP TRIGGER IF EXISTS upper_conferences ON public.conferences;
CREATE TRIGGER upper_conferences BEFORE INSERT OR UPDATE ON public.conferences FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS upper_stations ON public.stations;
CREATE TRIGGER upper_stations BEFORE INSERT OR UPDATE ON public.stations FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS upper_districts ON public.districts;
CREATE TRIGGER upper_districts BEFORE INSERT OR UPDATE ON public.districts FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS upper_churches ON public.churches;
CREATE TRIGGER upper_churches BEFORE INSERT OR UPDATE ON public.churches FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS upper_departments ON public.departments;
CREATE TRIGGER upper_departments BEFORE INSERT OR UPDATE ON public.departments FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();

CREATE UNIQUE INDEX IF NOT EXISTS conferences_name_unique_idx ON public.conferences(name);
CREATE UNIQUE INDEX IF NOT EXISTS stations_conference_name_unique_idx ON public.stations(conference_id, name);
CREATE UNIQUE INDEX IF NOT EXISTS districts_station_name_unique_idx ON public.districts(station_id, name);
CREATE UNIQUE INDEX IF NOT EXISTS churches_district_name_unique_idx ON public.churches(district_id, name);
CREATE UNIQUE INDEX IF NOT EXISTS departments_name_unique_idx ON public.departments(name);

-- Keep a linked organization record for each existing hierarchy row.
UPDATE public.organizations o SET name=c.name, updated_at=now()
FROM public.conferences c WHERE o.legacy_table='conferences' AND o.legacy_id=c.id;
INSERT INTO public.organizations(kind, name, slug, legacy_table, legacy_id, privacy, created_at)
SELECT 'conference'::public.org_kind, c.name, 'conference-' || c.id::text, 'conferences', c.id, 'public', c.created_at
FROM public.conferences c
WHERE NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.legacy_table='conferences' AND o.legacy_id=c.id);

UPDATE public.organizations o SET name=s.name, parent_id=po.id, updated_at=now()
FROM public.stations s LEFT JOIN public.organizations po ON po.legacy_table='conferences' AND po.legacy_id=s.conference_id
WHERE o.legacy_table='stations' AND o.legacy_id=s.id;
INSERT INTO public.organizations(kind, name, slug, parent_id, legacy_table, legacy_id, privacy, created_at)
SELECT 'organization'::public.org_kind, s.name, 'station-' || s.id::text, po.id, 'stations', s.id, 'public', s.created_at
FROM public.stations s
LEFT JOIN public.organizations po ON po.legacy_table='conferences' AND po.legacy_id=s.conference_id
WHERE NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.legacy_table='stations' AND o.legacy_id=s.id);

UPDATE public.organizations o SET name=d.name, parent_id=po.id, updated_at=now()
FROM public.districts d LEFT JOIN public.organizations po ON po.legacy_table='stations' AND po.legacy_id=d.station_id
WHERE o.legacy_table='districts' AND o.legacy_id=d.id;
INSERT INTO public.organizations(kind, name, slug, parent_id, legacy_table, legacy_id, privacy, created_at)
SELECT 'district'::public.org_kind, d.name, 'district-' || d.id::text, po.id, 'districts', d.id, 'public', d.created_at
FROM public.districts d
LEFT JOIN public.organizations po ON po.legacy_table='stations' AND po.legacy_id=d.station_id
WHERE NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.legacy_table='districts' AND o.legacy_id=d.id);

UPDATE public.organizations o SET name=ch.name, parent_id=po.id, updated_at=now()
FROM public.churches ch LEFT JOIN public.organizations po ON po.legacy_table='districts' AND po.legacy_id=ch.district_id
WHERE o.legacy_table='churches' AND o.legacy_id=ch.id;
INSERT INTO public.organizations(kind, name, slug, parent_id, legacy_table, legacy_id, privacy, created_at)
SELECT 'church'::public.org_kind, ch.name, 'church-' || ch.id::text, po.id, 'churches', ch.id, 'public', ch.created_at
FROM public.churches ch
LEFT JOIN public.organizations po ON po.legacy_table='districts' AND po.legacy_id=ch.district_id
WHERE NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.legacy_table='churches' AND o.legacy_id=ch.id);

UPDATE public.organizations o SET name=dep.name, updated_at=now()
FROM public.departments dep WHERE o.legacy_table='departments' AND o.legacy_id=dep.id;
INSERT INTO public.organizations(kind, name, slug, legacy_table, legacy_id, privacy, created_at)
SELECT 'department'::public.org_kind, dep.name, 'department-' || dep.id::text, 'departments', dep.id, 'public', dep.created_at
FROM public.departments dep
WHERE NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.legacy_table='departments' AND o.legacy_id=dep.id);

-- ---------- Messaging repair ----------
CREATE OR REPLACE FUNCTION public.ensure_group_conversation(_group uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE gid uuid; gname text; creator uuid; cid uuid;
BEGIN
  SELECT id, name, created_by INTO gid, gname, creator FROM public.groups WHERE id=_group;
  IF gid IS NULL THEN RAISE EXCEPTION 'group not found'; END IF;

  SELECT id INTO cid FROM public.conversations WHERE group_id=gid LIMIT 1;
  IF cid IS NULL THEN
    INSERT INTO public.conversations(kind, title, group_id, created_by)
    VALUES ('group', gname, gid, COALESCE(creator, auth.uid())) RETURNING id INTO cid;
  ELSE
    UPDATE public.conversations SET kind='group', title=COALESCE(title, gname), group_id=gid WHERE id=cid;
  END IF;

  INSERT INTO public.conversation_members(conversation_id, user_id)
  SELECT cid, gm.user_id FROM public.group_members gm WHERE gm.group_id=gid
  ON CONFLICT (conversation_id, user_id) DO NOTHING;

  RETURN cid;
END $$;
GRANT EXECUTE ON FUNCTION public.ensure_group_conversation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_group_conversation(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.open_group_chat(_group uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); priv public.group_privacy; cid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  SELECT privacy INTO priv FROM public.groups WHERE id=_group;
  IF priv IS NULL THEN RAISE EXCEPTION 'group not found'; END IF;
  IF priv = 'private' AND NOT public.is_group_member(_group, me) THEN RAISE EXCEPTION 'private group'; END IF;
  IF priv = 'public' AND NOT public.is_group_member(_group, me) THEN
    INSERT INTO public.group_members(group_id, user_id, role) VALUES (_group, me, 'member') ON CONFLICT DO NOTHING;
  END IF;
  cid := public.ensure_group_conversation(_group);
  INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me) ON CONFLICT DO NOTHING;
  RETURN cid;
END $$;
GRANT EXECUTE ON FUNCTION public.open_group_chat(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_group_chat(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.start_dm(_other uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  me uuid := auth.uid();
  cid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  IF _other IS NULL OR me = _other THEN RAISE EXCEPTION 'invalid recipient'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=_other) THEN RAISE EXCEPTION 'recipient not found'; END IF;

  SELECT c.id INTO cid
  FROM public.conversations c
  WHERE c.kind='dm'
    AND EXISTS (SELECT 1 FROM public.conversation_members m WHERE m.conversation_id=c.id AND m.user_id=me)
    AND EXISTS (SELECT 1 FROM public.conversation_members m WHERE m.conversation_id=c.id AND m.user_id=_other)
    AND (SELECT count(*) FROM public.conversation_members m WHERE m.conversation_id=c.id) = 2
  ORDER BY c.created_at
  LIMIT 1;

  IF cid IS NULL THEN
    INSERT INTO public.conversations(kind, created_by) VALUES ('dm', me) RETURNING id INTO cid;
  END IF;

  INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me), (cid, _other)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;
  RETURN cid;
END $$;
GRANT EXECUTE ON FUNCTION public.start_dm(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_dm(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.join_group(_group uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); cid uuid; priv public.group_privacy;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  SELECT privacy INTO priv FROM public.groups WHERE id=_group;
  IF priv <> 'public' THEN RAISE EXCEPTION 'invite only'; END IF;
  INSERT INTO public.group_members(group_id, user_id, role) VALUES (_group, me, 'member') ON CONFLICT DO NOTHING;
  cid := public.ensure_group_conversation(_group);
  INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me) ON CONFLICT DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.accept_group_invite(_invite uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid := auth.uid(); gid uuid; cid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  SELECT group_id INTO gid FROM public.group_invites WHERE id=_invite AND invitee_id=me AND status='pending';
  IF gid IS NULL THEN RAISE EXCEPTION 'invite not found'; END IF;
  INSERT INTO public.group_members(group_id, user_id, role) VALUES (gid, me, 'member') ON CONFLICT DO NOTHING;
  cid := public.ensure_group_conversation(gid);
  INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me) ON CONFLICT DO NOTHING;
  UPDATE public.group_invites SET status='accepted', decided_at=now() WHERE id=_invite;
  RETURN gid;
END $$;

SELECT public.ensure_group_conversation(id) FROM public.groups;

DROP POLICY IF EXISTS conv_select_member ON public.conversations;
DROP POLICY IF EXISTS "conv_select_member" ON public.conversations;
DROP POLICY IF EXISTS conv_select_visible ON public.conversations;
CREATE POLICY conv_select_visible ON public.conversations FOR SELECT TO authenticated USING (
  public.is_conv_member(id, auth.uid())
  OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id = conversations.group_id AND g.privacy='public')
);

DROP POLICY IF EXISTS cm_select_member ON public.conversation_members;
DROP POLICY IF EXISTS "cm_select_member" ON public.conversation_members;
DROP POLICY IF EXISTS cm_select_visible ON public.conversation_members;
CREATE POLICY cm_select_visible ON public.conversation_members FOR SELECT TO authenticated USING (
  public.is_conv_member(conversation_id, auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.conversations c JOIN public.groups g ON g.id=c.group_id
    WHERE c.id = conversation_members.conversation_id AND g.privacy='public'
  )
);

DROP POLICY IF EXISTS msg_select_member ON public.messages;
DROP POLICY IF EXISTS "msg_select_member" ON public.messages;
DROP POLICY IF EXISTS msg_select_visible ON public.messages;
CREATE POLICY msg_select_visible ON public.messages FOR SELECT TO authenticated USING (
  public.is_conv_member(conversation_id, auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.conversations c JOIN public.groups g ON g.id=c.group_id
    WHERE c.id = messages.conversation_id AND g.privacy='public'
  )
);

DROP POLICY IF EXISTS msg_insert_member ON public.messages;
DROP POLICY IF EXISTS "msg_insert_member" ON public.messages;
CREATE POLICY msg_insert_member ON public.messages FOR INSERT TO authenticated WITH CHECK (
  auth.uid() = sender_id AND public.is_conv_member(conversation_id, auth.uid())
);

DROP POLICY IF EXISTS posts_select_visible ON public.posts;
DROP POLICY IF EXISTS "posts_select_visible" ON public.posts;
DROP POLICY IF EXISTS "Read posts by scope" ON public.posts;
CREATE POLICY posts_select_visible ON public.posts FOR SELECT TO authenticated USING (
  author_id = auth.uid()
  OR (group_id IS NULL AND scope = 'public')
  OR (group_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.groups g WHERE g.id=posts.group_id AND g.privacy='public'))
  OR (group_id IS NOT NULL AND public.is_group_member(group_id, auth.uid()))
  OR (group_id IS NULL AND scope = 'church' AND EXISTS (SELECT 1 FROM public.user_memberships um WHERE um.user_id=auth.uid() AND um.church_id=posts.church_id))
  OR (group_id IS NULL AND scope = 'department' AND EXISTS (SELECT 1 FROM public.user_departments ud WHERE ud.user_id=auth.uid() AND ud.department_id=posts.department_id))
);

DROP POLICY IF EXISTS "Users create own posts" ON public.posts;
DROP POLICY IF EXISTS posts_insert_own_visible_scope ON public.posts;
CREATE POLICY posts_insert_own_visible_scope ON public.posts FOR INSERT TO authenticated WITH CHECK (
  auth.uid() = author_id
  AND (
    (group_id IS NULL AND scope = 'public')
    OR (group_id IS NULL AND scope = 'church' AND EXISTS (SELECT 1 FROM public.user_memberships um WHERE um.user_id=auth.uid() AND um.church_id=posts.church_id))
    OR (group_id IS NULL AND scope = 'department' AND EXISTS (SELECT 1 FROM public.user_departments ud WHERE ud.user_id=auth.uid() AND ud.department_id=posts.department_id))
    OR (group_id IS NOT NULL AND public.is_group_member(group_id, auth.uid()))
  )
);

-- ---------- Stories: multiple selected posts/media and music ----------
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS audio_url text;
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS source_post_id uuid REFERENCES public.posts(id) ON DELETE SET NULL;
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS media_items jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS stories_author_created_idx ON public.stories(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stories_source_post_idx ON public.stories(source_post_id);

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.stories;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.posts;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;