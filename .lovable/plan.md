
# AdventNet — Two-Phase Build

To keep quality high, the project is split into two phases. This plan covers **Phase 1** in detail and lists Phase 2 at the end.

---

## Why posts look "missing" right now

I checked the database: posts are saving correctly (4 exist, RLS allows public reads). The visible symptoms come from the frontend, not storage:

1. The feed query selects `profile:profiles(...)` — if a row has no matching profile, the join returns silently but the card has nothing to render.
2. New users who haven't finished the 5-step onboarding get auto-redirected to `/onboarding` and never see the feed.
3. Realtime is wired but the channel is recreated on every render of `index.tsx`, which can stall updates.

All three are fixed in Phase 1.

---

## Phase 1 — Foundation + Social Core (this build)

### 1. Bug fixes & storage
- Fix feed: stop requiring onboarding to view the public feed; make profile join tolerant of missing rows; stabilize the realtime channel.
- Confirm Supabase Storage buckets (`post-media`, `avatars`) and add a new `page-media` bucket for org logos/covers. All uploads (photos, videos, documents, org assets) go through Supabase Storage with signed URLs.
- Add a `documents` attachment type to posts (PDF/Doc upload + link previews).

### 2. Username login
- Add `username` (unique, lowercase, 3–20 chars) to `profiles`.
- Signup form collects: name, **username**, email, password.
- Sign-in form takes **username + password**. Behind the scenes we look up the email for that username via a security-definer RPC, then call Supabase auth with email+password. (Supabase requires an email under the hood; the user never sees it after signup.)
- Username availability check while typing.

### 3. Facebook-style UI overhaul
- New top app bar (logo + search + notifications + messenger icons).
- Story-style horizontal rail under the header (placeholder for Phase 2 stories, used in Phase 1 for "Today's Devotion" + Sabbath card).
- Redesigned `PostCard`: avatar + name + time + scope chip, large media, like/comment/share/save action row, inline comment thread with replies.
- Composer redesigned to match Facebook ("What's on your mind?") with photo/video/document/event quick actions.
- Bottom nav (mobile) and left rail (desktop ≥ md): Home, Explore, Create, Messages (placeholder in P1), AI, Profile.
- Blue/white Facebook-inspired theme tokens in `src/styles.css`.

### 4. Pages (organizations)
A unified `pages` table covering every Adventist entity type:
- Types: General Conference, Division, Union, Conference, Mission, Station, District, Local Church, Ministry, Institution, School, Hospital.
- Fields: name, slug, type, parent_page_id (hierarchy), description, logo_url, cover_url, location, verified flag.
- Admins table `page_admins` (page_id, user_id, role: owner/editor).
- Followers table `page_followers`.
- Existing churches/conferences/stations/districts stay for onboarding; on first creation of a Page for a church, we auto-link it.
- Page profile route `/p/$slug` with cover, logo, About, Posts, Events, Followers, Follow button.
- Posts can be authored *as a page* by its admins.
- Discovery: when creating a Page, search existing pages first to prevent duplicates.

### 5. Events
- `events` table: title, description, starts_at, ends_at, location, cover_url, organizer_page_id or organizer_user_id.
- `event_rsvps` (going / interested).
- Create-event flow from composer and from Page admin view.
- `/events` list (upcoming, near me, from pages you follow) and `/events/$id` detail with RSVP + share.

### 6. Explore + Search
- `/explore` route: trending posts (likes + comments in last 7 days), suggested pages, upcoming events.
- Global search (top bar): people (by username/name), pages, events, posts. Single endpoint with tabbed results.

### 7. Enhanced feed ranking
- Default feed mixes: posts from followed users, followed pages, your church/department, and trending public posts. Ordered by a simple recency + engagement score.

### 8. Comments & engagement
- Threaded replies on comments (one level deep).
- Save, share (Web Share API + copy link), report (writes to `post_reports`).

### 9. AI assistant (already exists — light upgrade)
- Keep current `/advent-ai` chat. Add quick-prompt chips for: write announcement, draft devotional, sermon outline, Sabbath School lesson, event description.
- (Deep knowledge base + admin-curated content moves to Phase 2.)

---

## Phase 2 — Communication, Admin, Polish (next build, not now)

- Direct messages + group chats (Supabase Realtime).
- Notifications system (likes, comments, follows, messages, event reminders, page announcements) with bell dropdown and `/notifications` page.
- Admin console: user_roles table, content moderation queue, report handling, Page verification workflow with badge.
- Verification badges shown across feed/profile/pages.
- Stories (24-hour ephemeral posts).
- Push notifications (web push).
- AI knowledge base (curated Adventist sources, retrieval-augmented answers).
- Performance: pagination/infinite scroll, image optimization, caching.

---

## Technical Details

**Database migrations (Phase 1):**
- `profiles`: add `username text unique`, `username_lower text unique generated`, backfill from email prefix; RPC `get_email_for_username(username)` (security definer) for login lookup.
- New tables: `pages`, `page_admins`, `page_followers`, `events`, `event_rsvps`, `post_reports`, `post_attachments` (for documents).
- `posts`: add `page_id uuid null` (post authored as page), `document_url text null`.
- RLS on every new table; `GRANT` blocks per the template's rules.
- Storage: new private bucket `page-media` + RLS policies (page admins write, anyone read via signed URL).

**Frontend:**
- New routes: `/explore`, `/p/$slug`, `/events`, `/events/$id`, `/search`, `/pages/new`.
- Refactor `AppLayout` for the new top bar + responsive left rail.
- New components: `TopBar`, `LeftRail`, `StoryRail`, `PageCard`, `EventCard`, `CommentThread`, `CreatePageDialog`, `CreateEventDialog`, `SearchSheet`.
- Username login flow in `auth.tsx` using a server function that calls the lookup RPC then signs in.

**Out of scope for Phase 1 (lands in Phase 2):** messaging, notifications center, admin tools, verification, stories, push.

---

Shall I proceed with Phase 1 as scoped above?
