ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS members_can_edit_art boolean NOT NULL DEFAULT false;

DROP POLICY IF EXISTS groups_update_owner_admin ON public.groups;
CREATE POLICY groups_update_owner_admin ON public.groups
FOR UPDATE TO authenticated
USING (
  auth.uid() = created_by
  OR public.group_role(id, auth.uid()) = ANY (ARRAY['owner','admin'])
  OR (members_can_edit_art AND public.is_group_member(id, auth.uid()))
)
WITH CHECK (
  auth.uid() = created_by
  OR public.group_role(id, auth.uid()) = ANY (ARRAY['owner','admin'])
  OR (members_can_edit_art AND public.is_group_member(id, auth.uid()))
);