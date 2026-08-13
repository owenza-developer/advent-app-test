CREATE TABLE public.hymn_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  language text NOT NULL DEFAULT 'en',
  language_name text NOT NULL DEFAULT 'English',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.hymn_collections TO anon, authenticated;
GRANT ALL ON public.hymn_collections TO service_role;
ALTER TABLE public.hymn_collections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hymn_collections_read" ON public.hymn_collections FOR SELECT USING (true);
CREATE POLICY "hymn_collections_admin_write" ON public.hymn_collections FOR ALL TO authenticated
  USING (public.is_platform_admin(auth.uid())) WITH CHECK (public.is_platform_admin(auth.uid()));

CREATE TABLE public.hymns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id uuid NOT NULL REFERENCES public.hymn_collections(id) ON DELETE CASCADE,
  number integer NOT NULL,
  title text NOT NULL,
  lyrics text NOT NULL,
  author text,
  tune text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (collection_id, number)
);
CREATE INDEX hymns_collection_idx ON public.hymns(collection_id, number);
GRANT SELECT ON public.hymns TO anon, authenticated;
GRANT ALL ON public.hymns TO service_role;
ALTER TABLE public.hymns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hymns_read" ON public.hymns FOR SELECT USING (true);
CREATE POLICY "hymns_admin_write" ON public.hymns FOR ALL TO authenticated
  USING (public.is_platform_admin(auth.uid())) WITH CHECK (public.is_platform_admin(auth.uid()));

CREATE TABLE public.hymn_favorites (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hymn_id uuid NOT NULL REFERENCES public.hymns(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, hymn_id)
);
GRANT SELECT, INSERT, DELETE ON public.hymn_favorites TO authenticated;
GRANT ALL ON public.hymn_favorites TO service_role;
ALTER TABLE public.hymn_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hymn_fav_own" ON public.hymn_favorites FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.saved_verses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  translation text NOT NULL DEFAULT 'KJV',
  book_id integer NOT NULL,
  book_name text NOT NULL,
  chapter integer NOT NULL,
  verse_start integer NOT NULL,
  verse_end integer,
  text text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_verses_user_idx ON public.saved_verses(user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_verses TO authenticated;
GRANT ALL ON public.saved_verses TO service_role;
ALTER TABLE public.saved_verses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "saved_verses_own" ON public.saved_verses FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER saved_verses_updated_at BEFORE UPDATE ON public.saved_verses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.reading_positions (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  ref jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reading_positions TO authenticated;
GRANT ALL ON public.reading_positions TO service_role;
ALTER TABLE public.reading_positions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reading_positions_own" ON public.reading_positions FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER reading_positions_updated_at BEFORE UPDATE ON public.reading_positions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.hymn_collections (code, name, language, language_name, sort_order) VALUES
  ('sdah-en', 'SDA Hymnal (English)', 'en', 'English', 1),
  ('nyimbo-sw', 'Nyimbo za Kristo (Kiswahili)', 'sw', 'Kiswahili', 2);

INSERT INTO public.hymns (collection_id, number, title, lyrics, author)
SELECT c.id, v.number, v.title, v.lyrics, v.author
FROM public.hymn_collections c,
(VALUES
 (1,'Praise to the Lord, the Almighty','Praise to the Lord, the Almighty, the King of creation!
O my soul, praise Him, for He is thy health and salvation!
All ye who hear, now to His temple draw near;
Join me in glad adoration!

Praise to the Lord, who o''er all things so wondrously reigneth,
Shelters thee under His wings, yea, so gently sustaineth!
Hast thou not seen how thy desires e''er have been
Granted in what He ordaineth?','Joachim Neander'),
 (73,'Holy, Holy, Holy','Holy, holy, holy! Lord God Almighty!
Early in the morning our song shall rise to Thee;
Holy, holy, holy! merciful and mighty!
God in three Persons, blessed Trinity!

Holy, holy, holy! all the saints adore Thee,
Casting down their golden crowns around the glassy sea;
Cherubim and seraphim falling down before Thee,
Which wert, and art, and evermore shalt be.','Reginald Heber'),
 (100,'Amazing Grace','Amazing grace! how sweet the sound,
That saved a wretch like me!
I once was lost, but now am found,
Was blind, but now I see.

''Twas grace that taught my heart to fear,
And grace my fears relieved;
How precious did that grace appear
The hour I first believed!','John Newton'),
 (108,'Amazing Love (And Can It Be)','And can it be that I should gain
An interest in the Savior''s blood?
Died He for me, who caused His pain?
For me, who Him to death pursued?
Amazing love! how can it be
That Thou, my God, shouldst die for me!','Charles Wesley'),
 (159,'Alas! and Did My Saviour Bleed','Alas! and did my Saviour bleed,
And did my Sovereign die?
Would He devote that sacred head
For sinners such as I?

At the cross, at the cross where I first saw the light,
And the burden of my heart rolled away.','Isaac Watts'),
 (190,'Christ the Lord Is Risen Today','Christ the Lord is risen today, Alleluia!
Sons of men and angels say, Alleluia!
Raise your joys and triumphs high, Alleluia!
Sing, ye heavens, and earth reply, Alleluia!','Charles Wesley'),
 (248,'Jesus Shall Reign','Jesus shall reign where''er the sun
Does his successive journeys run;
His kingdom stretch from shore to shore,
Till moons shall wax and wane no more.','Isaac Watts'),
 (300,'Rock of Ages','Rock of Ages, cleft for me,
Let me hide myself in Thee;
Let the water and the blood,
From Thy riven side which flowed,
Be of sin the double cure,
Cleanse me from its guilt and power.','Augustus Toplady'),
 (330,'Take My Life, and Let It Be','Take my life, and let it be
Consecrated, Lord, to Thee;
Take my moments and my days,
Let them flow in ceaseless praise.','Frances R. Havergal'),
 (382,'Blest Be the Tie That Binds','Blest be the tie that binds
Our hearts in Christian love;
The fellowship of kindred minds
Is like to that above.','John Fawcett'),
 (388,'Sabbath Morning (Safely Through Another Week)','Safely through another week
God has brought us on our way;
Let us now a blessing seek
On the approaching Sabbath day;
Day of all the week the best,
Emblem of eternal rest.','John Newton'),
 (516,'''Tis So Sweet to Trust in Jesus','''Tis so sweet to trust in Jesus,
Just to take Him at His word;
Just to rest upon His promise,
Just to know, "Thus saith the Lord."

Jesus, Jesus, how I trust Him!
How I''ve proved Him o''er and o''er!','Louisa M. R. Stead'),
 (530,'It Is Well with My Soul','When peace, like a river, attendeth my way,
When sorrows like sea billows roll;
Whatever my lot, Thou hast taught me to say,
It is well, it is well with my soul.','Horatio G. Spafford'),
 (610,'Abide with Me','Abide with me: fast falls the eventide;
The darkness deepens; Lord, with me abide:
When other helpers fail, and comforts flee,
Help of the helpless, oh, abide with me.','Henry F. Lyte'),
 (633,'What a Friend We Have in Jesus','What a friend we have in Jesus,
All our sins and griefs to bear!
What a privilege to carry
Everything to God in prayer!','Joseph M. Scriven')
) AS v(number, title, lyrics, author)
WHERE c.code = 'sdah-en';

INSERT INTO public.hymns (collection_id, number, title, lyrics, author)
SELECT c.id, v.number, v.title, v.lyrics, v.author
FROM public.hymn_collections c,
(VALUES
 (1,'Neema Ya Ajabu','Neema ya ajabu, sauti tamu sana,
Iliyoniokoa mimi;
Nilipotea, sasa naonekana,
Nilikuwa kipofu, sasa naona.','John Newton'),
 (2,'Mwamba Wa Milele','Mwamba wa milele, uliopasuka,
Nijifiche ndani yako;
Maji na damu vitokavyo kwako,
Viniponye dhambi zangu.','Augustus Toplady'),
 (3,'Rafiki Yetu Yesu','Rafiki wa kweli Yesu,
Hubeba dhambi zetu;
Ni heshima kumwendea
Kwa maombi kila siku.','Joseph M. Scriven')
) AS v(number, title, lyrics, author)
WHERE c.code = 'nyimbo-sw';