-- 1. Platform admin roles
CREATE TYPE public.platform_role AS ENUM ('super_admin','admin','moderator');

CREATE TABLE public.platform_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.platform_role NOT NULL DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.platform_admins TO authenticated;
GRANT ALL ON public.platform_admins TO service_role;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_platform_role(_user_id uuid, _role public.platform_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_platform_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = _user_id);
$$;

CREATE POLICY "anyone can read platform admins" ON public.platform_admins FOR SELECT TO authenticated USING (true);
CREATE POLICY "super admin manages admins" ON public.platform_admins FOR ALL TO authenticated
  USING (public.has_platform_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_platform_role(auth.uid(),'super_admin'));

INSERT INTO public.platform_admins (user_id, role)
VALUES ('98c4d744-5463-4b73-a0b3-b10ebce61b94','super_admin')
ON CONFLICT DO NOTHING;

-- 2. Organizations: official status
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS is_official boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS official_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_by uuid,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS website text;

ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS perms text[] NOT NULL DEFAULT '{}';

-- platform admins can update / verify any organization
CREATE POLICY "platform admins manage organizations" ON public.organizations FOR UPDATE TO authenticated
  USING (public.is_platform_admin(auth.uid()))
  WITH CHECK (public.is_platform_admin(auth.uid()));

-- 3. Official account requests
CREATE TABLE public.official_account_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  org_kind public.org_kind NOT NULL,
  org_name text NOT NULL,
  parent_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  applicant_name text NOT NULL,
  applicant_title text NOT NULL,
  applicant_email text NOT NULL,
  applicant_phone text,
  location text,
  evidence_url text,
  notes text,
  status text NOT NULL DEFAULT 'pending',
  review_note text,
  decided_at timestamptz,
  decided_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.official_account_requests TO authenticated;
GRANT UPDATE ON public.official_account_requests TO authenticated;
GRANT ALL ON public.official_account_requests TO service_role;
ALTER TABLE public.official_account_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own or admin read requests" ON public.official_account_requests FOR SELECT TO authenticated
  USING (requester_id = auth.uid() OR public.is_platform_admin(auth.uid()));
CREATE POLICY "create own request" ON public.official_account_requests FOR INSERT TO authenticated
  WITH CHECK (requester_id = auth.uid() AND status = 'pending');
CREATE POLICY "admins decide requests" ON public.official_account_requests FOR UPDATE TO authenticated
  USING (public.is_platform_admin(auth.uid()))
  WITH CHECK (public.is_platform_admin(auth.uid()));

CREATE TRIGGER oar_updated_at BEFORE UPDATE ON public.official_account_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Audit log
CREATE TABLE public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_audit_log TO authenticated;
GRANT ALL ON public.admin_audit_log TO service_role;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read audit" ON public.admin_audit_log FOR SELECT TO authenticated
  USING (public.is_platform_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.log_admin_action(_action text, _entity_type text, _entity_id uuid, _detail jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.admin_audit_log(actor_id, action, entity_type, entity_id, detail)
  VALUES (auth.uid(), _action, _entity_type, _entity_id, coalesce(_detail,'{}'::jsonb));
END $$;

-- 5. Publishing as an organization
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS posted_as_org boolean NOT NULL DEFAULT false;
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
ALTER TABLE public.org_events ADD COLUMN IF NOT EXISTS posted_as_org boolean NOT NULL DEFAULT true;

-- 6. Approve / reject official requests (super admin & admins only)
CREATE OR REPLACE FUNCTION public.decide_official_request(_req uuid, _decision text, _note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; oid uuid; s text;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO r FROM public.official_account_requests WHERE id = _req;
  IF r IS NULL THEN RAISE EXCEPTION 'request not found'; END IF;
  IF _decision NOT IN ('approved','rejected','suspended') THEN RAISE EXCEPTION 'invalid decision'; END IF;

  IF _decision = 'approved' THEN
    oid := r.org_id;
    IF oid IS NULL THEN
      INSERT INTO public.organizations(kind, name, slug, description, owner_id, privacy, parent_id)
      VALUES (r.org_kind, upper(r.org_name),
              lower(regexp_replace(r.org_name,'[^a-zA-Z0-9]+','-','g')) || '-' || substr(r.id::text,1,6),
              r.notes, r.requester_id, 'public', r.parent_id)
      RETURNING id INTO oid;
    END IF;
    UPDATE public.organizations
      SET is_official = true, official_status = 'approved', verified_at = now(), verified_by = auth.uid(),
          contact_email = coalesce(contact_email, r.applicant_email), parent_id = coalesce(parent_id, r.parent_id)
      WHERE id = oid;
    INSERT INTO public.organization_members(org_id, user_id, role, title, perms)
      VALUES (oid, r.requester_id, 'admin', r.applicant_title, ARRAY['content','events','moderation'])
      ON CONFLICT (org_id, user_id) DO UPDATE SET role = 'admin', title = EXCLUDED.title;
  ELSE
    oid := r.org_id;
    IF oid IS NOT NULL THEN
      UPDATE public.organizations SET is_official = false, official_status = _decision WHERE id = oid;
    END IF;
  END IF;

  UPDATE public.official_account_requests
    SET status = _decision, review_note = _note, decided_at = now(), decided_by = auth.uid(), org_id = coalesce(oid, org_id)
    WHERE id = _req;

  PERFORM public.log_admin_action('official_request_' || _decision, 'official_account_request', _req,
    jsonb_build_object('org_id', oid, 'note', _note));

  INSERT INTO public.notifications(user_id, kind, actor_id, entity_id, data)
    VALUES (r.requester_id, 'official_request', auth.uid(), _req, jsonb_build_object('status', _decision, 'org_id', oid));

  RETURN oid;
END $$;

-- 7. Auto-follow the AdventNet administration profile
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uname text;
  dname text;
  admin_id uuid;
BEGIN
  uname := lower(coalesce(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)));
  uname := regexp_replace(uname, '[^a-z0-9_]', '', 'g');
  IF uname = '' THEN uname := 'user_' || substr(NEW.id::text, 1, 8); END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = uname) THEN
    uname := uname || '_' || substr(NEW.id::text, 1, 6);
  END IF;
  dname := coalesce(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1));
  INSERT INTO public.profiles (id, display_name, username) VALUES (NEW.id, dname, uname);

  SELECT user_id INTO admin_id FROM public.platform_admins WHERE role = 'super_admin' LIMIT 1;
  IF admin_id IS NOT NULL AND admin_id <> NEW.id THEN
    INSERT INTO public.follows(follower_id, target_type, target_id)
    VALUES (NEW.id, 'user', admin_id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- everyone already registered follows the administration profile
INSERT INTO public.follows(follower_id, target_type, target_id)
SELECT p.id, 'user', '98c4d744-5463-4b73-a0b3-b10ebce61b94'::uuid
FROM public.profiles p
WHERE p.id <> '98c4d744-5463-4b73-a0b3-b10ebce61b94'
  AND NOT EXISTS (
    SELECT 1 FROM public.follows f
    WHERE f.follower_id = p.id AND f.target_type = 'user' AND f.target_id = '98c4d744-5463-4b73-a0b3-b10ebce61b94'
  );