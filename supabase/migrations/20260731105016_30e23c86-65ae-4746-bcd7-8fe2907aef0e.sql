-- 1. Normalize names
UPDATE public.conferences SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.stations SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.districts SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));
UPDATE public.churches SET name = UPPER(TRIM(name)) WHERE name <> UPPER(TRIM(name));

-- 2. Merge duplicate conferences
WITH keep AS (
  SELECT name, MIN(id::text)::uuid AS keep_id FROM public.conferences GROUP BY name HAVING COUNT(*) > 1
), dup AS (
  SELECT c.id AS dup_id, k.keep_id FROM public.conferences c JOIN keep k ON k.name = c.name AND c.id <> k.keep_id
)
UPDATE public.stations s SET conference_id = d.keep_id FROM dup d WHERE s.conference_id = d.dup_id;
WITH keep AS (
  SELECT name, MIN(id::text)::uuid AS keep_id FROM public.conferences GROUP BY name HAVING COUNT(*) > 1
), dup AS (
  SELECT c.id AS dup_id, k.keep_id FROM public.conferences c JOIN keep k ON k.name = c.name AND c.id <> k.keep_id
)
UPDATE public.user_memberships m SET conference_id = d.keep_id FROM dup d WHERE m.conference_id = d.dup_id;
DELETE FROM public.conferences c USING (
  SELECT name, MIN(id::text)::uuid AS keep_id FROM public.conferences GROUP BY name
) k WHERE c.name = k.name AND c.id <> k.keep_id;

-- 3. Merge duplicate stations (per conference)
WITH keep AS (
  SELECT conference_id, name, MIN(id::text)::uuid AS keep_id FROM public.stations GROUP BY conference_id, name
), dup AS (
  SELECT s.id AS dup_id, k.keep_id FROM public.stations s JOIN keep k ON k.conference_id = s.conference_id AND k.name = s.name AND s.id <> k.keep_id
)
UPDATE public.districts d SET station_id = x.keep_id FROM dup x WHERE d.station_id = x.dup_id;
WITH keep AS (
  SELECT conference_id, name, MIN(id::text)::uuid AS keep_id FROM public.stations GROUP BY conference_id, name
), dup AS (
  SELECT s.id AS dup_id, k.keep_id FROM public.stations s JOIN keep k ON k.conference_id = s.conference_id AND k.name = s.name AND s.id <> k.keep_id
)
UPDATE public.user_memberships m SET station_id = x.keep_id FROM dup x WHERE m.station_id = x.dup_id;
DELETE FROM public.stations s USING (
  SELECT conference_id, name, MIN(id::text)::uuid AS keep_id FROM public.stations GROUP BY conference_id, name
) k WHERE s.conference_id = k.conference_id AND s.name = k.name AND s.id <> k.keep_id;

-- 4. Merge duplicate districts (per station)
WITH keep AS (
  SELECT station_id, name, MIN(id::text)::uuid AS keep_id FROM public.districts GROUP BY station_id, name
), dup AS (
  SELECT d.id AS dup_id, k.keep_id FROM public.districts d JOIN keep k ON k.station_id = d.station_id AND k.name = d.name AND d.id <> k.keep_id
)
UPDATE public.churches c SET district_id = x.keep_id FROM dup x WHERE c.district_id = x.dup_id;
WITH keep AS (
  SELECT station_id, name, MIN(id::text)::uuid AS keep_id FROM public.districts GROUP BY station_id, name
), dup AS (
  SELECT d.id AS dup_id, k.keep_id FROM public.districts d JOIN keep k ON k.station_id = d.station_id AND k.name = d.name AND d.id <> k.keep_id
)
UPDATE public.user_memberships m SET district_id = x.keep_id FROM dup x WHERE m.district_id = x.dup_id;
DELETE FROM public.districts d USING (
  SELECT station_id, name, MIN(id::text)::uuid AS keep_id FROM public.districts GROUP BY station_id, name
) k WHERE d.station_id = k.station_id AND d.name = k.name AND d.id <> k.keep_id;

-- 5. Merge duplicate churches (per district)
WITH keep AS (
  SELECT district_id, name, MIN(id::text)::uuid AS keep_id FROM public.churches GROUP BY district_id, name
), dup AS (
  SELECT c.id AS dup_id, k.keep_id FROM public.churches c JOIN keep k ON k.district_id = c.district_id AND k.name = c.name AND c.id <> k.keep_id
)
UPDATE public.user_memberships m SET church_id = x.keep_id FROM dup x WHERE m.church_id = x.dup_id;
WITH keep AS (
  SELECT district_id, name, MIN(id::text)::uuid AS keep_id FROM public.churches GROUP BY district_id, name
), dup AS (
  SELECT c.id AS dup_id, k.keep_id FROM public.churches c JOIN keep k ON k.district_id = c.district_id AND k.name = c.name AND c.id <> k.keep_id
)
UPDATE public.posts p SET church_id = x.keep_id FROM dup x WHERE p.church_id = x.dup_id;
DELETE FROM public.churches c USING (
  SELECT district_id, name, MIN(id::text)::uuid AS keep_id FROM public.churches GROUP BY district_id, name
) k WHERE c.district_id = k.district_id AND c.name = k.name AND c.id <> k.keep_id;

-- 6. Uppercase triggers + uniqueness
DROP TRIGGER IF EXISTS conferences_upper ON public.conferences;
CREATE TRIGGER conferences_upper BEFORE INSERT OR UPDATE ON public.conferences FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS stations_upper ON public.stations;
CREATE TRIGGER stations_upper BEFORE INSERT OR UPDATE ON public.stations FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS districts_upper ON public.districts;
CREATE TRIGGER districts_upper BEFORE INSERT OR UPDATE ON public.districts FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();
DROP TRIGGER IF EXISTS churches_upper ON public.churches;
CREATE TRIGGER churches_upper BEFORE INSERT OR UPDATE ON public.churches FOR EACH ROW EXECUTE FUNCTION public.uppercase_name();

CREATE UNIQUE INDEX IF NOT EXISTS conferences_name_uniq ON public.conferences (name);
CREATE UNIQUE INDEX IF NOT EXISTS stations_name_uniq ON public.stations (conference_id, name);
CREATE UNIQUE INDEX IF NOT EXISTS districts_name_uniq ON public.districts (station_id, name);
CREATE UNIQUE INDEX IF NOT EXISTS churches_name_uniq ON public.churches (district_id, name);

-- 7. Owner/admin-only edits
DROP POLICY IF EXISTS groups_update_creator ON public.groups;
CREATE POLICY groups_update_owner_admin ON public.groups FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR public.group_role(id, auth.uid()) IN ('owner','admin'))
  WITH CHECK (auth.uid() = created_by OR public.group_role(id, auth.uid()) IN ('owner','admin'));

DROP POLICY IF EXISTS org_update_admin ON public.organizations;
CREATE POLICY org_update_owner_admin ON public.organizations FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id OR public.org_user_role(id, auth.uid()) = 'admin')
  WITH CHECK (auth.uid() = owner_id OR public.org_user_role(id, auth.uid()) = 'admin');

-- 8. Story extras
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS background text;
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'public';