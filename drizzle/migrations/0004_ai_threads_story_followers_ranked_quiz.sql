CREATE TABLE public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'New conversation',
  messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_conversations TO authenticated;
GRANT ALL ON public.ai_conversations TO service_role;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own ai conversations" ON public.ai_conversations FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX ai_conversations_user_idx ON public.ai_conversations(user_id, updated_at DESC);

CREATE TABLE public.story_views (
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, viewer_id)
);
GRANT SELECT, INSERT ON public.story_views TO authenticated;
GRANT ALL ON public.story_views TO service_role;
ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "viewer records own view" ON public.story_views FOR INSERT TO authenticated WITH CHECK (auth.uid() = viewer_id);
CREATE POLICY "viewer or owner reads views" ON public.story_views FOR SELECT TO authenticated USING (
  auth.uid() = viewer_id OR EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_id AND s.author_id = auth.uid())
);

-- Stories: visible to the author and their followers only
DROP POLICY IF EXISTS "stories_select_active" ON public.stories;
DROP POLICY IF EXISTS "removed stories hidden" ON public.stories;
CREATE POLICY "removed stories hidden" ON public.stories AS RESTRICTIVE FOR SELECT TO authenticated
  USING ((removed_at IS NULL) OR (author_id = auth.uid()) OR public.is_platform_admin(auth.uid()));
CREATE POLICY "stories visible to followers" ON public.stories FOR SELECT TO authenticated USING (
  expires_at > now() AND (
    author_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.follows f WHERE f.follower_id = auth.uid() AND f.target_type = 'user' AND f.target_id = stories.author_id
    )
  )
);

CREATE OR REPLACE FUNCTION public.users_with_active_story(_ids uuid[])
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT author_id FROM public.stories
  WHERE author_id = ANY(_ids) AND expires_at > now() AND removed_at IS NULL
$$;
GRANT EXECUTE ON FUNCTION public.users_with_active_story(uuid[]) TO authenticated;

-- Quiz: practice vs ranked
ALTER TABLE public.quiz_scores ADD COLUMN mode text NOT NULL DEFAULT 'ranked';
DROP POLICY IF EXISTS "Users insert own scores" ON public.quiz_scores;
CREATE POLICY "Users insert own practice scores" ON public.quiz_scores FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND mode = 'practice');

CREATE OR REPLACE FUNCTION public.submit_ranked_quiz(_category text, _difficulty text, _score int, _total int, _duration int)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); new_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _total < 5 OR _total > 30 OR _score < 0 OR _score > _total THEN RAISE EXCEPTION 'Invalid result'; END IF;
  IF _difficulty NOT IN ('easy','medium','hard') THEN RAISE EXCEPTION 'Invalid difficulty'; END IF;
  IF _duration < _total * 2 THEN RAISE EXCEPTION 'Result rejected: answered too fast'; END IF;
  IF EXISTS (SELECT 1 FROM public.quiz_scores WHERE user_id = uid AND mode = 'ranked' AND created_at > now() - interval '60 seconds') THEN
    RAISE EXCEPTION 'Please wait a minute between ranked games';
  END IF;
  INSERT INTO public.quiz_scores(user_id, category, difficulty, score, total, duration_seconds, mode)
  VALUES (uid, _category, _difficulty, _score, _total, _duration, 'ranked') RETURNING id INTO new_id;
  RETURN new_id;
END $$;
GRANT EXECUTE ON FUNCTION public.submit_ranked_quiz(text,text,int,int,int) TO authenticated;