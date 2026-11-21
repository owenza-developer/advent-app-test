# Church and Conference Communities

## What will change
- Add simple, polished church and conference directories and individual community pages, with linked navigation and relevant posts.
- Show clickable church and conference affiliations on profiles; keep departments optional and hide station/district details.
- Simplify account setup to Conference → Church → optional departments while retaining historical station/district records in storage.
- Prevent duplicate church names within a conference, regardless of capitalization or surrounding spaces, and handle conflicts safely.
- Tighten only relevant access rules; preserve existing account, post, and organization features.

## Technical details
- Reuse the existing `churches`, `conferences`, `user_memberships`, and `posts` data, with authenticated reads and existing row-level access rules.
- Add a database uniqueness guarantee for normalized church names per conference, after confirming there are no current duplicates.
- Verify the new pages, setup flow, profile links, duplicate protection, and current security findings without deleting historical records.