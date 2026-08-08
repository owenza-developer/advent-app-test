ALTER TABLE public.org_events
  ADD COLUMN IF NOT EXISTS banner_url text,
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS is_online boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS livestream_url text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS price_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS capacity integer,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS schedule jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS speakers jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS gallery jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS resources jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.org_events ALTER COLUMN org_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS org_events_starts_at_idx ON public.org_events (starts_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_events TO authenticated;
GRANT ALL ON public.org_events TO service_role;

DROP POLICY IF EXISTS "events readable" ON public.org_events;
CREATE POLICY "events readable" ON public.org_events
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "events insert by leaders" ON public.org_events;
CREATE POLICY "events insert by leaders" ON public.org_events
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND (org_id IS NULL OR public.org_user_role(org_id, auth.uid()) IN ('admin','moderator'))
  );

DROP POLICY IF EXISTS "events update by leaders" ON public.org_events;
CREATE POLICY "events update by leaders" ON public.org_events
  FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR (org_id IS NOT NULL AND public.org_user_role(org_id, auth.uid()) IN ('admin','moderator')))
  WITH CHECK (created_by = auth.uid() OR (org_id IS NOT NULL AND public.org_user_role(org_id, auth.uid()) IN ('admin','moderator')));

DROP POLICY IF EXISTS "events delete by leaders" ON public.org_events;
CREATE POLICY "events delete by leaders" ON public.org_events
  FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR (org_id IS NOT NULL AND public.org_user_role(org_id, auth.uid()) IN ('admin','moderator')));

CREATE TABLE IF NOT EXISTS public.event_rsvps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.org_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'going',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_rsvps TO authenticated;
GRANT ALL ON public.event_rsvps TO service_role;

ALTER TABLE public.event_rsvps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rsvps readable" ON public.event_rsvps;
CREATE POLICY "rsvps readable" ON public.event_rsvps FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "rsvps own insert" ON public.event_rsvps;
CREATE POLICY "rsvps own insert" ON public.event_rsvps FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "rsvps own update" ON public.event_rsvps;
CREATE POLICY "rsvps own update" ON public.event_rsvps FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "rsvps own delete" ON public.event_rsvps;
CREATE POLICY "rsvps own delete" ON public.event_rsvps FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP TRIGGER IF EXISTS event_rsvps_updated_at ON public.event_rsvps;
CREATE TRIGGER event_rsvps_updated_at BEFORE UPDATE ON public.event_rsvps
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();