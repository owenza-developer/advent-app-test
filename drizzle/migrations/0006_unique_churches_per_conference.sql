CREATE UNIQUE INDEX IF NOT EXISTS churches_conference_name_normalized_uidx
ON public.churches (conference_id, upper(btrim(name)))
WHERE conference_id IS NOT NULL;