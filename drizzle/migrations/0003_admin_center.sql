ALTER TYPE public.platform_role ADD VALUE IF NOT EXISTS 'moderation_admin';
ALTER TYPE public.platform_role ADD VALUE IF NOT EXISTS 'user_admin';
ALTER TYPE public.platform_role ADD VALUE IF NOT EXISTS 'content_admin';
ALTER TYPE public.platform_role ADD VALUE IF NOT EXISTS 'org_admin';
ALTER TYPE public.platform_role ADD VALUE IF NOT EXISTS 'event_admin';
ALTER TYPE public.platform_role ADD VALUE IF NOT EXISTS 'support_admin';

-- Permission check per admin area
CREATE OR REPLACE FUNCTION public.admin_can(_user uuid, _area text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins a WHERE a.user_id = _user AND (
    a.role::text IN ('super_admin','admin')
    OR (_area = 'moderation' AND a.role::text IN ('moderator','moderation_admin','content_admin'))
    OR (_area = 'users' AND a.role::text IN ('user_admin','moderation_admin','support_admin'))
    OR (_area = 'content' AND a.role::text IN ('moderator','content_admin','moderation_admin'))
    OR (_area = 'orgs' AND a.role::text IN ('org_admin'))
    OR (_area = 'events' AND a.role::text IN ('event_admin','content_admin'))
    OR (_area = 'view')
  ))
$$;

-- Account standing
CREATE TABLE public.user_moderation (
  user_id uuid PRIMARY KEY,
  status text NOT NULL DEFAULT 'active',
  suspended_until timestamptz,
  disabled_features text[] NOT NULL DEFAULT '{}',
  warnings_count integer NOT NULL DEFAULT 0,
  force_logout_at timestamptz,
  reason text,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_moderation TO authenticated;
GRANT ALL ON public.user_moderation TO service_role;
ALTER TABLE public.user_moderation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or admin reads standing" ON public.user_moderation FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_platform_admin(auth.uid()));

CREATE TABLE public.moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  entity_type text,
  entity_id uuid,
  report_id uuid,
  action text NOT NULL,
  reason text,
  previous_status text,
  new_status text,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.moderation_actions TO authenticated;
GRANT ALL ON public.moderation_actions TO service_role;
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or admin reads actions" ON public.moderation_actions FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_platform_admin(auth.uid()));

CREATE TABLE public.moderation_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  action_id uuid REFERENCES public.moderation_actions(id) ON DELETE SET NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  decision text,
  decision_note text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.moderation_appeals TO authenticated;
GRANT ALL ON public.moderation_appeals TO service_role;
ALTER TABLE public.moderation_appeals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or admin reads appeals" ON public.moderation_appeals FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_platform_admin(auth.uid()));
CREATE POLICY "users file appeals" ON public.moderation_appeals FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- Report workflow fields
ALTER TABLE public.content_reports
  ADD COLUMN IF NOT EXISTS target_user_id uuid,
  ADD COLUMN IF NOT EXISTS admin_notes text,
  ADD COLUMN IF NOT EXISTS resolved_by uuid,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz;

-- Audit detail fields
ALTER TABLE public.admin_audit_log
  ADD COLUMN IF NOT EXISTS reason text,
  ADD COLUMN IF NOT EXISTS previous_status text,
  ADD COLUMN IF NOT EXISTS new_status text;

-- Soft removal of content
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS removed_at timestamptz;
ALTER TABLE public.post_comments ADD COLUMN IF NOT EXISTS removed_at timestamptz;
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS removed_at timestamptz;

CREATE POLICY "removed posts hidden" ON public.posts AS RESTRICTIVE FOR SELECT
  USING (removed_at IS NULL OR author_id = auth.uid() OR public.is_platform_admin(auth.uid()));
CREATE POLICY "admins read all posts" ON public.posts FOR SELECT TO authenticated
  USING (public.is_platform_admin(auth.uid()));
CREATE POLICY "removed comments hidden" ON public.post_comments AS RESTRICTIVE FOR SELECT
  USING (removed_at IS NULL OR author_id = auth.uid() OR public.is_platform_admin(auth.uid()));
CREATE POLICY "removed stories hidden" ON public.stories AS RESTRICTIVE FOR SELECT
  USING (removed_at IS NULL OR author_id = auth.uid() OR public.is_platform_admin(auth.uid()));
CREATE POLICY "admins read all stories" ON public.stories FOR SELECT TO authenticated
  USING (public.is_platform_admin(auth.uid()));
CREATE POLICY "admins read all groups" ON public.groups FOR SELECT TO authenticated
  USING (public.is_platform_admin(auth.uid()));
CREATE POLICY "admins delete groups" ON public.groups FOR DELETE TO authenticated
  USING (public.admin_can(auth.uid(), 'content'));
CREATE POLICY "admins manage events" ON public.org_events FOR ALL TO authenticated
  USING (public.admin_can(auth.uid(), 'events')) WITH CHECK (public.admin_can(auth.uid(), 'events'));
CREATE POLICY "admins manage streams" ON public.livestreams FOR UPDATE TO authenticated
  USING (public.admin_can(auth.uid(), 'content')) WITH CHECK (public.admin_can(auth.uid(), 'content'));
CREATE POLICY "admins read all streams" ON public.livestreams FOR SELECT TO authenticated
  USING (public.is_platform_admin(auth.uid()));

-- Feature permission check used by enforcement
CREATE OR REPLACE FUNCTION public.user_can(_user uuid, _feature text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.user_moderation m WHERE m.user_id = _user AND (
      m.status = 'banned'
      OR (m.status = 'suspended' AND (m.suspended_until IS NULL OR m.suspended_until > now()))
      OR _feature = ANY(m.disabled_features)
    )
  )
$$;

CREATE POLICY "restricted users cannot post" ON public.posts AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.user_can(auth.uid(), 'posting'));
CREATE POLICY "restricted users cannot comment" ON public.post_comments AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.user_can(auth.uid(), 'commenting'));
CREATE POLICY "restricted users cannot stream" ON public.livestreams AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.user_can(auth.uid(), 'livestreaming'));
CREATE POLICY "restricted users cannot post stories" ON public.stories AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.user_can(auth.uid(), 'posting'));

CREATE OR REPLACE FUNCTION public.send_message(_conversation uuid, _body text, _attachment_url text DEFAULT NULL::text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  me uuid := auth.uid();
  msg_id uuid;
  clean_body text := nullif(trim(coalesce(_body, '')), '');
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  IF NOT public.user_can(me, 'messaging') THEN RAISE EXCEPTION 'messaging is disabled on your account'; END IF;
  IF _conversation IS NULL THEN RAISE EXCEPTION 'conversation required'; END IF;
  IF clean_body IS NULL AND nullif(trim(coalesce(_attachment_url, '')), '') IS NULL THEN
    RAISE EXCEPTION 'message required';
  END IF;
  IF NOT public.is_conv_member(_conversation, me) THEN
    RAISE EXCEPTION 'not a member of this chat';
  END IF;
  INSERT INTO public.messages(conversation_id, sender_id, body, attachment_url)
  VALUES (_conversation, me, clean_body, nullif(trim(coalesce(_attachment_url, '')), ''))
  RETURNING id INTO msg_id;
  UPDATE public.conversation_members SET last_read_at = now()
  WHERE conversation_id = _conversation AND user_id = me;
  RETURN msg_id;
END
$function$;

-- Moderate a user account
CREATE OR REPLACE FUNCTION public.admin_moderate_user(_user uuid, _action text, _reason text DEFAULT NULL, _days integer DEFAULT NULL, _features text[] DEFAULT NULL, _report uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE prev text; nxt text; aid uuid;
BEGIN
  IF NOT public.admin_can(auth.uid(), 'users') AND NOT public.admin_can(auth.uid(), 'moderation') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF public.has_platform_role(_user, 'super_admin') THEN RAISE EXCEPTION 'the super administrator cannot be moderated'; END IF;
  INSERT INTO public.user_moderation(user_id) VALUES (_user) ON CONFLICT DO NOTHING;
  SELECT status INTO prev FROM public.user_moderation WHERE user_id = _user;
  nxt := prev;
  IF _action = 'warn' THEN
    UPDATE public.user_moderation SET warnings_count = warnings_count + 1 WHERE user_id = _user;
  ELSIF _action = 'restrict' THEN
    nxt := 'restricted';
    UPDATE public.user_moderation SET status = 'restricted', disabled_features = coalesce(_features, '{}') WHERE user_id = _user;
  ELSIF _action = 'suspend' THEN
    nxt := 'suspended';
    UPDATE public.user_moderation SET status = 'suspended', force_logout_at = now(),
      suspended_until = CASE WHEN _days IS NULL THEN NULL ELSE now() + make_interval(days => _days) END WHERE user_id = _user;
  ELSIF _action = 'ban' THEN
    nxt := 'banned';
    UPDATE public.user_moderation SET status = 'banned', force_logout_at = now(), suspended_until = NULL WHERE user_id = _user;
  ELSIF _action = 'restore' THEN
    nxt := 'active';
    UPDATE public.user_moderation SET status = 'active', suspended_until = NULL, disabled_features = '{}' WHERE user_id = _user;
  ELSIF _action = 'force_logout' THEN
    UPDATE public.user_moderation SET force_logout_at = now() WHERE user_id = _user;
  ELSE RAISE EXCEPTION 'invalid action'; END IF;
  UPDATE public.user_moderation SET reason = coalesce(_reason, reason), updated_by = auth.uid(), updated_at = now() WHERE user_id = _user;
  INSERT INTO public.moderation_actions(user_id, entity_type, entity_id, report_id, action, reason, previous_status, new_status, actor_id)
    VALUES (_user, 'user', _user, _report, _action, _reason, prev, nxt, auth.uid()) RETURNING id INTO aid;
  INSERT INTO public.admin_audit_log(actor_id, action, entity_type, entity_id, detail, reason, previous_status, new_status)
    VALUES (auth.uid(), 'user_' || _action, 'user', _user, jsonb_build_object('days', _days, 'features', _features, 'report', _report), _reason, prev, nxt);
  IF _action IN ('warn','restrict','suspend','ban') THEN
    INSERT INTO public.notifications(user_id, kind, actor_id, entity_id, data)
      VALUES (_user, 'moderation', NULL, aid, jsonb_build_object('action', _action, 'reason', _reason));
  END IF;
END $$;

-- Remove / restore content
CREATE OR REPLACE FUNCTION public.admin_moderate_content(_type text, _id uuid, _action text, _reason text DEFAULT NULL, _report uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner uuid; ts timestamptz;
BEGIN
  IF NOT public.admin_can(auth.uid(), 'content') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _action NOT IN ('remove','restore') THEN RAISE EXCEPTION 'invalid action'; END IF;
  ts := CASE WHEN _action = 'remove' THEN now() ELSE NULL END;
  IF _type IN ('post','video','reel') THEN
    UPDATE public.posts SET removed_at = ts WHERE id = _id RETURNING author_id INTO owner;
  ELSIF _type = 'comment' THEN
    UPDATE public.post_comments SET removed_at = ts WHERE id = _id RETURNING author_id INTO owner;
  ELSIF _type = 'story' THEN
    UPDATE public.stories SET removed_at = ts WHERE id = _id RETURNING author_id INTO owner;
  ELSIF _type = 'livestream' AND _action = 'remove' THEN
    UPDATE public.livestreams SET status = 'ended', ended_at = now() WHERE id = _id RETURNING host_id INTO owner;
  ELSE RAISE EXCEPTION 'unsupported content type'; END IF;
  INSERT INTO public.moderation_actions(user_id, entity_type, entity_id, report_id, action, reason, previous_status, new_status, actor_id)
    VALUES (owner, _type, _id, _report, 'content_' || _action, _reason,
      CASE WHEN _action='remove' THEN 'visible' ELSE 'removed' END,
      CASE WHEN _action='remove' THEN 'removed' ELSE 'visible' END, auth.uid());
  INSERT INTO public.admin_audit_log(actor_id, action, entity_type, entity_id, detail, reason, previous_status, new_status)
    VALUES (auth.uid(), 'content_' || _action, _type, _id, jsonb_build_object('owner', owner, 'report', _report), _reason,
      CASE WHEN _action='remove' THEN 'visible' ELSE 'removed' END,
      CASE WHEN _action='remove' THEN 'removed' ELSE 'visible' END);
END $$;

-- Report decisions
CREATE OR REPLACE FUNCTION public.admin_update_report(_report uuid, _status text, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE prev text;
BEGIN
  IF NOT public.admin_can(auth.uid(), 'moderation') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _status NOT IN ('open','investigating','dismissed','resolved','escalated') THEN RAISE EXCEPTION 'invalid status'; END IF;
  SELECT status INTO prev FROM public.content_reports WHERE id = _report;
  UPDATE public.content_reports SET status = _status,
    admin_notes = CASE WHEN _note IS NULL OR _note = '' THEN admin_notes ELSE coalesce(admin_notes || E'\n', '') || to_char(now(),'YYYY-MM-DD HH24:MI') || ': ' || _note END,
    resolved_by = CASE WHEN _status IN ('dismissed','resolved') THEN auth.uid() ELSE resolved_by END,
    resolved_at = CASE WHEN _status IN ('dismissed','resolved') THEN now() ELSE resolved_at END
  WHERE id = _report;
  INSERT INTO public.admin_audit_log(actor_id, action, entity_type, entity_id, detail, reason, previous_status, new_status)
    VALUES (auth.uid(), 'report_' || _status, 'report', _report, '{}'::jsonb, _note, prev, _status);
END $$;

-- Appeal decisions
CREATE OR REPLACE FUNCTION public.admin_decide_appeal(_appeal uuid, _decision text, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ap record;
BEGIN
  IF NOT public.admin_can(auth.uid(), 'moderation') AND NOT public.admin_can(auth.uid(), 'users') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _decision NOT IN ('maintained','reduced','reversed','confirmed') THEN RAISE EXCEPTION 'invalid decision'; END IF;
  SELECT * INTO ap FROM public.moderation_appeals WHERE id = _appeal;
  IF ap IS NULL THEN RAISE EXCEPTION 'appeal not found'; END IF;
  UPDATE public.moderation_appeals SET status = 'decided', decision = _decision, decision_note = _note, decided_by = auth.uid(), decided_at = now() WHERE id = _appeal;
  IF _decision = 'reversed' THEN
    PERFORM public.admin_moderate_user(ap.user_id, 'restore', coalesce(_note, 'Appeal granted'));
  ELSIF _decision = 'reduced' THEN
    UPDATE public.user_moderation SET status = 'restricted', suspended_until = NULL, force_logout_at = NULL WHERE user_id = ap.user_id AND status IN ('suspended','banned');
  END IF;
  INSERT INTO public.admin_audit_log(actor_id, action, entity_type, entity_id, detail, reason, new_status)
    VALUES (auth.uid(), 'appeal_' || _decision, 'appeal', _appeal, jsonb_build_object('user', ap.user_id), _note, _decision);
  INSERT INTO public.notifications(user_id, kind, actor_id, entity_id, data)
    VALUES (ap.user_id, 'appeal', NULL, _appeal, jsonb_build_object('decision', _decision, 'note', _note));
END $$;

-- Analytics
CREATE OR REPLACE FUNCTION public.admin_stats(_from timestamptz, _to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT jsonb_build_object(
    'users', (SELECT count(*) FROM public.profiles),
    'registrations', (SELECT count(*) FROM public.profiles WHERE created_at BETWEEN _from AND _to),
    'active_users', (SELECT count(DISTINCT u) FROM (
        SELECT author_id u FROM public.posts WHERE created_at BETWEEN _from AND _to
        UNION SELECT author_id FROM public.post_comments WHERE created_at BETWEEN _from AND _to
        UNION SELECT user_id FROM public.post_reactions WHERE created_at BETWEEN _from AND _to
        UNION SELECT sender_id FROM public.messages WHERE created_at BETWEEN _from AND _to) x),
    'posts', (SELECT count(*) FROM public.posts WHERE created_at BETWEEN _from AND _to AND NOT is_reel),
    'reels', (SELECT count(*) FROM public.posts WHERE created_at BETWEEN _from AND _to AND is_reel),
    'comments', (SELECT count(*) FROM public.post_comments WHERE created_at BETWEEN _from AND _to),
    'reactions', (SELECT count(*) FROM public.post_reactions WHERE created_at BETWEEN _from AND _to),
    'saves', (SELECT count(*) FROM public.saved_posts WHERE created_at BETWEEN _from AND _to),
    'follows', (SELECT count(*) FROM public.follows WHERE created_at BETWEEN _from AND _to),
    'messages', (SELECT count(*) FROM public.messages WHERE created_at BETWEEN _from AND _to),
    'stories', (SELECT count(*) FROM public.stories WHERE created_at BETWEEN _from AND _to),
    'groups', (SELECT count(*) FROM public.groups),
    'events', (SELECT count(*) FROM public.org_events WHERE created_at BETWEEN _from AND _to),
    'livestreams', (SELECT count(*) FROM public.livestreams WHERE created_at BETWEEN _from AND _to),
    'reports', (SELECT count(*) FROM public.content_reports WHERE created_at BETWEEN _from AND _to),
    'open_reports', (SELECT count(*) FROM public.content_reports WHERE status IN ('open','investigating','escalated')),
    'organizations', (SELECT count(*) FROM public.organizations),
    'suspended', (SELECT count(*) FROM public.user_moderation WHERE status IN ('suspended','banned'))
  ) INTO r;
  RETURN r;
END $$;
