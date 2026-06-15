CREATE OR REPLACE FUNCTION public.uppercase_name() RETURNS trigger
LANGUAGE plpgsql
SET search_path=public
AS $$
BEGIN
  NEW.name := UPPER(TRIM(NEW.name));
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.ensure_group_conversation(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.open_group_chat(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.start_dm(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.join_group(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.accept_group_invite(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_conv_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.group_role(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.org_user_role(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.approve_join_request(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_organization(text, text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_group(text, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.decline_group_invite(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_group_role(uuid, uuid, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.ensure_group_conversation(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.open_group_chat(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.start_dm(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_group(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.accept_group_invite(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_conv_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.group_role(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.org_user_role(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_join_request(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_organization(text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_group(text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decline_group_invite(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_group_role(uuid, uuid, text) TO authenticated, service_role;