# AdventNet update: simpler hierarchy, church/conference pages, TikTok Reels, Plus limits

Everything is additive. No accounts, posts, scores, conversations or Station/District records are deleted.

## 1. Simpler sign-up hierarchy
- Onboarding and profile ask only for Conference, then Church (filtered to that Conference), then optional multiple departments.
- Choosing a church fills its Conference automatically.
- Missing Conference or Church: "Request to add" form, reviewed by admins in the existing Admin dashboard (approve creates it once, no duplicates).
- Station and District disappear from screens; old data stays in place and churches gain a direct link to their Conference (back-filled from existing records).

## 2. Church pages (`/church/<name>`)
- Cover, logo, description, location, parent Conference, announcements, events, photos, videos, members.
- Members post, comment, react, save, share; authors edit/delete their own; church admins/moderators moderate.
- Department tabs inside the page (Youth, Pathfinder, Ambassadors, Women's, Music, Health, ...). Department leaders manage only their tab.

## 3. Conference pages (`/conference/<name>`)
- Logo, cover, description, official updates, events, media, follow button.
- Searchable directory of every church under it, linking to each church page; newly approved churches appear automatically.
- Conference officials publish and manage only within their Conference.

## 4. TikTok-style Reels
- One video at a time, autoplay when visible, pause off-screen, preload next, endless loading.
- Side rail: like, comment sheet with replies, share (in-app and device share), save, follow creator, sound toggle, view count.
- Caption with hashtags/mentions; tap creator, church or conference to open its page.
- Menu: report, block, mute creator, "Not interested" (hidden from that user's feed).
- Upload flow: pick/record video, trim start/end, choose cover frame, text overlay, caption, volume; save as draft or publish; edit caption or delete later. Only tools that genuinely work are shown.
- Ranking: followed creators, own church/conference, engagement, minus muted/not-interested.

## 5. Bible game limits
- Free: 10 questions/day. Plus: 50/day. Shared across all quiz modes.
- Counted on the server per answered question, once per question (refresh/retry/other device cannot bypass). Resets daily at 00:00 East Africa Time.
- Limit messages: free users see the Plus option; Plus users see when it resets.
- Existing scores, badges and leaderboards untouched.

## 6. Advent AI limits
- Free daily allowance set by the administrator in the Admin dashboard (default 15/day).
- Plus: high fair-use allowance (default 300/day, also adjustable) — never advertised as unlimited.
- Enforced in the server before calling the AI; friendly message with "Explore Plus" link when used up.
- Saved conversations remain as today.

## 7. Plus status without payments
- Payments stay disconnected. Admins can grant or remove Plus for a user from the Admin dashboard (with an end date). Limits read only this server-side record.
- The Plus page is updated to show 10 vs 50 questions and the AI allowances.

## Technical details
- New tables: `org_requests`, `daily_usage` (user, kind, day, count, unique question keys), `user_plus` (admin-managed), `app_limits` (admin-editable), `reel_views`, `reel_drafts`, `user_mutes`, `not_interested`, `comment` reply column (`parent_id`). All with RLS + grants.
- `churches.conference_id` added and back-filled via district → station → conference; `organizations` used for page identity, followed, and admin scoping via existing `organization_members` roles plus a department-scope column.
- Security-definer functions: `consume_quiz_question(question_key)` and `consume_ai_message()` returning remaining allowance; called from the quiz page and `chatWithAdventAI`.
- Tests for the 10/50 limits and the reset-day calculation.
- Replaces the AGENTS.md rule about Plus being presentation-only with one separating shared plan data from server-side entitlement checks.

## Needs from you
- Real Plus payments later require a paid Lovable plan; until then admins grant Plus manually.
