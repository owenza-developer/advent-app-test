REVOKE EXECUTE ON FUNCTION public.send_message(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.start_dm(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.ensure_group_conversation(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.open_group_chat(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.join_group(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.accept_group_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_message(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_dm(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_group_conversation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_group_chat(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_group_invite(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.bump_conv_last_message()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id;
  RETURN NEW;
END
$function$;