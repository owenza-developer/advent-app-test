CREATE TABLE public.quiz_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'bible',
  difficulty text NOT NULL DEFAULT 'easy',
  score integer NOT NULL DEFAULT 0,
  total integer NOT NULL DEFAULT 0,
  duration_seconds integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.quiz_scores TO authenticated;
GRANT ALL ON public.quiz_scores TO service_role;

ALTER TABLE public.quiz_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone signed in can read scores"
  ON public.quiz_scores FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users insert own scores"
  ON public.quiz_scores FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE INDEX quiz_scores_leaderboard_idx ON public.quiz_scores (category, score DESC, duration_seconds ASC);
