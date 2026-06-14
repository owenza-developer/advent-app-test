# Phase 3 Plan — AdventNet

This is a large request. I'll break it into shippable chunks, fix the live bugs first, then layer the organization & monetization systems on top of the existing schema (nothing removed).

## Backend note

You're already on a Supabase project (ref `ddikcafpybxfxjlpfipj`) provisioned through Lovable Cloud. That **is** a real Supabase project — same Postgres, same Auth, same Storage, same dashboard access via the "View Backend" button. Migrating to a *different* Supabase project would require exporting/importing all current users, posts, media and rewiring env vars (destructive + days of downtime). I'll keep using this Supabase project as the single backend. If you specifically want to move to a separate Supabase org you own, say the word and I'll write a migration guide — but I won't do it silently.

## Chunk A — Bug fixes (do first)

1. **Messaging actually works**
  - Audit `start_dm` RPC + RLS on `messages` / `conversation_members`. Confirm INSERT policy allows the sender. Add missing policy if needed.
  - "Message" button on `/u/$username` profile → calls `start_dm` → navigates to thread. Verify it exists and surface errors with toast.
2. **Group invites + admin controls**
  - New table `group_invites(group_id, inviter_id, invitee_id, status)`.
  - Add column `groups.members_can_invite boolean default true`.
  - Add `group_members.role` already exists (owner/admin/member) — enforce: only owner/admin (or any member when `members_can_invite`) can insert invites.
  - UI: on `/g/$slug` an "Invite" button opens user picker; invitee sees pending invite in `/messages` style inbox + accept/decline.
  - Owner/admin settings panel: toggle "Members can invite others".
3. **Comments**
  - Verify `post_comments` RLS allows SELECT to authenticated (so everyone sees others' comments) and INSERT with `author_id = auth.uid()`. Fix if missing.
  - Confirm `CommentThread` loads sibling profiles and renders replies; link author name → `/u/$username`.

## Chunk B — Stories upgrades

- Allow selecting multiple media items in one story post (loop through uploads, insert N rows).
- Add `stories.audio_url text` column. Composer offers: (a) pick audio file from device, (b) paste URL. Render an `<audio>` tag overlayed on the story viewer.
- (No music-licensing service integration — user supplies the file/URL.)

## Chunk C — Profile own-posts

- `/profile` already should list own posts. Confirm and add a "Posts | Reels | Saved" tab strip mirroring `/u/$username`.

## Chunk D — Departments as a first-class feed

- Use existing `departments` table. Add route `/d/$slug` showing posts tagged to that department.
- Add nullable `posts.department_id` column. Composer adds an optional "Post to department" picker (only shows departments the user belongs to via `user_departments`).
- Departments index page at `/departments` listing all with member counts.

## Chunk E — Smarter feed + filter button

- Feed scoring: posts the user has liked authors of get boosted; recency weight stays primary.
- Filter button in top bar of `/` opens a sheet: filter by Department, Church, Conference, or Group. Stored in URL query (`?dept=…`).
- "Common-level" auto-feeds reuse this filter (e.g. `/conference/$id`, `/church/$id`).

## Chunk F — User directory why+ notifications

- `/people` route: searchable list of all profiles, sorted by shared church → shared conference → recent activity (proxy for "nearby"). Follow + Message buttons inline.
- `notifications` table (`user_id`, `kind`, `actor_id`, `entity_id`, `read_at`). Triggers on `post_likes`, `post_comments`, `follows`, `group_invites`, `messages` (only for DMs not currently open). Bell icon in top bar with realtime unread count, `/notifications` route.

## Chunk G — Calls (audio/video)

- Add `call_sessions(id, caller_id, callee_id|group_id, kind, status, room_name, started_at, ended_at)`.
- Integrate **Daily.co** via their REST API to create rooms (free tier covers prototyping). Will require a `DAILY_API_KEY` secret — I'll ask before adding.
- "Call" / "Video call" buttons on profile + 1:1 chat header. Group chats get a "Start group call" button visible to all members.

## Chunk H — Organizations & monetization scaffold

New tables (additive, nothing removed):

- `organizations(id, kind: church|department|district|conference|organization, name, slug, description, avatar_url, cover_url, owner_id)`
- `organization_members(org_id, user_id, role: admin|moderator|member, joined_at)`
- `join_requests(org_id, user_id, status, message, created_at, decided_at, decided_by)`
- `subscription_plans(code: free|pro|enterprise, name, price_cents, features jsonb)` seeded
- `organization_subscriptions(org_id, plan_code, status, current_period_end, mpesa_till)`
- `payments(id, org_id, user_id, amount_cents, currency, provider: mpesa, status, external_ref, created_at)`

Roles enforced via security-definer helper `org_role(_org, _user)`; RLS uses it (no recursion).

Routes:

- `/org/new` create org wizard
- `/org/$slug` public org profile + Join button (triggers join_request unless public church/dept)
- `/org/$slug/dashboard` (admin/mod only): posts feed, announcements, events stub, members list w/ promote/demote/remove, basic counts (members, posts/30d, new requests), settings (privacy, billing placeholder), Join Requests inbox.
- Announcements = posts with `is_announcement=true` pinned at top of org page.
- Events = `org_events(org_id, title, starts_at, ends_at, location, description)`.

**Existing `churches`/`conferences`/`departments`/`districts` stay intact.** A trigger mirrors any new row in those tables into `organizations` with matching `kind` so org features apply to legacy entities too. The old onboarding selectors keep working.

Monetization is **structure-only**: plans seeded, no charging code wired. M-Pesa till `3054956` stored on the org subscription row for future Daraja integration; no Daraja calls made yet.

## Out of scope for this phase

- Real M-Pesa/Daraja charging
- Push notifications (only in-app bell)
- Geolocation-based "nearby" (proxied by shared org)
- Advanced analytics dashboards beyond counts
- Migrating to a different Supabase project

## What I need from you before I start

1. **Confirm I should keep using your current Supabase project** (the one already wired) instead of switching to a separate one. If switching, share the new project URL + anon key and accept downtime.
2. **Calls**: OK to use Daily.co (I'll request a `DAILY_API_KEY` secret after you confirm)? Or skip Chunk G for now.
3. **Order**: ship Chunk A (bug fixes) immediately, then B–H in order? Or prioritize differently?

Reply "go" with answrs to those 3 and I'll start with Chunk A.fix the bugs and don't interfere with the existing system just add the new one to run parrallell with the existing one without any interference at all cost,for call it's ok