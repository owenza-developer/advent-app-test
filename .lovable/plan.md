# Phase 2 — Build Plan

A large scope. I'll deliver it in one coordinated pass: bug fixes first, then social features (comments/profiles), then messaging, then groups, then the org-name normalization, then the Sabbath toggle.

## 1. Bug fixes

- **Reels/videos not appearing**: Composer currently uploads but the `is_reel` flag and `video_url` aren't being set reliably. Fix Composer so any post containing a video shows in `/reels`; ensure signed-URL refresh (1y signed URLs) and that the feed query also surfaces videos.
- **Saved posts empty**: Query in `saved.tsx` joins `posts → profiles` which silently drops rows. Refactor to two-step fetch (like the feed) and order by `saved_posts.created_at`.
- **Sabbath button missing**: Add a visible toggle in the top of `AppLayout` (sun icon) that flips a local "sabbath override" and shows the calm theme + banner regardless of geolocation.

## 2. Comments + profile viewing (Facebook-like)

- New `CommentThread` component on each `PostCard`: show all comments, author avatar + name (clickable → `/u/$username`), reply box for any signed-in user, realtime updates.
- New public route `/u/$username` showing that user's avatar, bio, church family, follower counts, and their posts/reels grid. Anyone signed in can view.
- "Message" button on the profile page → opens a DM thread.

## 3. Messaging (DM + group chat)

- Tables: `conversations` (type: dm|group, title, created_by), `conversation_members` (user_id, role), `messages` (conversation_id, sender_id, body, attachment_url).
- Route `/messages` (list of threads) and `/messages/$id` (thread view).
- "Messenger" icon in the top bar with unread badge.
- Realtime via `messages` channel filtered by conversation.
- DM starts via "Message" button on profiles (creates or reuses a 2-person convo).

## 4. Groups (public + private)

- Tables: `groups` (name, slug, description, privacy: public|private, cover_url), `group_members` (role: owner|admin|member, status: active|pending), and `posts.group_id` (nullable FK).
- Routes: `/groups` (browse + create), `/g/$slug` (group feed; posts/photos/videos via existing Composer scoped to group).
- Public groups: anyone can read posts; only members post.
- Private groups: only members can read or post; non-members see "Request to join".
- Group chat = a `conversations` row with `group_id` link, auto-created with each group.

## 5. Uppercase org names + autocomplete

- Migration: `UPDATE conferences/stations/districts/churches SET name = UPPER(name)`; add `CHECK (name = UPPER(name))` triggers; unique index on `UPPER(name)`.
- Onboarding inputs: uppercase as the user types, autocomplete dropdown from existing rows (case-insensitive ilike), "Create new …" option.

## 6. Layout polish

- Top bar with: logo, search, **Sabbath toggle**, Messenger, Notifications (stub), Profile menu.
- Bottom mobile nav: Home, Reels, Create, Messages, Profile.
- Left rail (desktop): Home, Reels, Saved, Groups, Messages, Profile, AI.

## Out of scope (defer)

- Notifications center (icon present, no inbox yet)
- Admin/verification/reports
- Stories, push notifications
- Group join-request approvals UI (auto-approve public; private = invite-only by owner)

## Database migrations (one batch)

1. `conversations`, `conversation_members`, `messages` + RLS + realtime publication
2. `groups`, `group_members` + RLS; add `posts.group_id`
3. Uppercase backfill + uniqueness on org tables
4. RPC `start_dm(other_user uuid) returns uuid` (security-definer to find-or-create a DM)

## Files

- New: `src/routes/messages.tsx`, `src/routes/messages.$id.tsx`, `src/routes/groups.tsx`, `src/routes/g.$slug.tsx`, `src/routes/u.$username.tsx`, `src/components/CommentThread.tsx`, `src/components/SabbathToggle.tsx`, `src/components/OrgCombobox.tsx`, `src/components/MessengerButton.tsx`
- Edit: `AppLayout.tsx`, `Composer.tsx`, `PostCard.tsx`, `saved.tsx`, `reels.tsx`, `onboarding.tsx`, `profile.tsx`, `styles.css`, `useSabbath.ts`

Approve and I'll build it in one go.OK,and also make it possible for users to be able to share stories which expire after 24 hours just like Facebook users can and it has all features which can also be executed just like in Facebook