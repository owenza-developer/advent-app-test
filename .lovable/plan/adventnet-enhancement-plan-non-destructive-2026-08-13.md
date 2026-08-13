# AdventNet enhancement plan (non-destructive)

I inspected the current app. Nothing existing will be removed or restructured. Here is what is already there versus what is genuinely missing.

## Already in the app (keep as-is, only extend)
Feed with posts/reels, stories, likes, comments, saved posts, groups, messaging with calls, events + RSVP, departments, organizations and official accounts, super-admin dashboard, notifications, people search, profiles, Advent AI, Sabbath mode, themes.

## Missing entirely
Bible, Hymns, Sabbath School Lessons, Bible Quiz, read-aloud, settings/legal pages, multi-reactions, post/comment management, notification preferences, privacy controls, Google sign-in, offline caching.

Because this is a very large scope, I will deliver it in phases so nothing breaks. Each phase is additive.

## Phase 1 — Spiritual resources hub (biggest gap)
- New "Resources" entry in the existing More menu (navigation untouched otherwise).
- **Bible**: book/chapter browsing, word and verse search, language selection, adjustable text size, bookmark/save verses, copy, share, continue-where-you-stopped, read-aloud. Content from a free public Bible API with local caching for offline reading. Always free.
- **Hymns**: multi-language hymn collections, search by number/title/words, open, favourite, save, share, copy, read-aloud. Data model built so new languages/collections are added as rows, not code.
- **Universal read-aloud**: one shared speech hook + a small speaker control (play/pause/resume/stop, speed where supported). Never auto-plays.
- Saved verses, saved passages and favourite hymns plug into the existing Saved page as new tabs.

## Phase 2 — Lessons and Quiz
- **Sabbath School Lessons**: archive organised by year → quarter → lesson → day, current quarter highlighted, previous quarters kept forever, memory verses, scripture refs, save/bookmark/share/copy, text size, reading progress, read-aloud, free.
- **Bible Quiz**: daily quiz plus topic, book, character and lesson quizzes; difficulty levels, scoring, explanations, retry, review wrong answers, progress, achievements/badges, optional leaderboard with a privacy toggle.

## Phase 3 — Social depth
- Post owner menu: edit (with an "Edited" marker), delete with confirmation, archive/restore, change audience, manage comments, copy link, share. Existing post actions stay.
- Reactions expanded to Like, Love, Care, Celebrate, Support, Insightful, Pray — existing likes migrate into "like" with no data loss.
- Comments: edit, delete, replies, reactions, report, moderation for authorised org admins, plus mention/reply notifications.
- Unified share sheet (native share where available) for posts, verses, hymns, lessons, events, quiz results and profiles, preserving original attribution on internal shares.

## Phase 4 — Account, settings, privacy, performance
- Google sign-in added alongside the current username/password login; persistent session so returning users land straight in; password recovery; clear logout kept.
- Expanded Settings/More: Account, Saved Content, Favourite Hymns, Saved Verses, Saved Posts, Language, Notifications, Privacy, Security, Help & Support, Report a Problem, About, Terms, Community Guidelines, Privacy Policy, Delete Account, Logout.
- Notification centre with per-category controls; privacy controls for who can see, comment, mention, message and find you.
- Low-data mode, pagination/lazy loading, image compression, offline caching of Bible/hymn/lesson text; accessibility labels and text-size support.
- Search extended across people, churches, organisations, departments, posts, hymns, verses, lessons, events and groups with filters.

## Technical notes
- New tables only (hymn collections/hymns, bible bookmarks/reading position, lesson quarters/lessons/progress, quiz banks/attempts/badges, post_reactions, comment tables, user settings). All with row-level security scoped to the owner, plus explicit grants. No existing table is dropped or renamed; existing likes are copied, not moved.
- Bible and hymn text is fetched from free sources and cached client-side, so nothing sits behind payment.
- Read-aloud uses the device's built-in speech engine, so there is no extra cost or dependency.

Confirm and I will start with Phase 1.
