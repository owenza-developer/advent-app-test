GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversation_members TO authenticated;
GRANT ALL ON public.conversation_members TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.groups TO authenticated;
GRANT ALL ON public.groups TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.group_members TO authenticated;
GRANT ALL ON public.group_members TO service_role;

CREATE OR REPLACE FUNCTION public.send_message(_conversation uuid, _body text, _attachment_url text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  me uuid := auth.uid();
  msg_id uuid;
  clean_body text := nullif(trim(coalesce(_body, '')), '');
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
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

  UPDATE public.conversation_members
  SET last_read_at = now()
  WHERE conversation_id = _conversation AND user_id = me;

  RETURN msg_id;
END
$function$;

GRANT EXECUTE ON FUNCTION public.send_message(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.start_dm(_other uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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

  INSERT INTO public.conversation_members(conversation_id, user_id)
  VALUES (cid, me), (cid, _other)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;

  RETURN cid;
END
$function$;

GRANT EXECUTE ON FUNCTION public.start_dm(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.ensure_group_conversation(_group uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
END
$function$;

GRANT EXECUTE ON FUNCTION public.ensure_group_conversation(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.open_group_chat(_group uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
END
$function$;

GRANT EXECUTE ON FUNCTION public.open_group_chat(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.join_group(_group uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE me uuid := auth.uid(); cid uuid; priv public.group_privacy;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'auth required'; END IF;
  SELECT privacy INTO priv FROM public.groups WHERE id=_group;
  IF priv <> 'public' THEN RAISE EXCEPTION 'invite only'; END IF;
  INSERT INTO public.group_members(group_id, user_id, role) VALUES (_group, me, 'member') ON CONFLICT DO NOTHING;
  cid := public.ensure_group_conversation(_group);
  INSERT INTO public.conversation_members(conversation_id, user_id) VALUES (cid, me) ON CONFLICT DO NOTHING;
END
$function$;

GRANT EXECUTE ON FUNCTION public.join_group(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_group_invite(_invite uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
END
$function$;

GRANT EXECUTE ON FUNCTION public.accept_group_invite(uuid) TO authenticated;

DROP TRIGGER IF EXISTS messages_bump_conversation_last_message ON public.messages;
CREATE TRIGGER messages_bump_conversation_last_message
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.bump_conv_last_message();