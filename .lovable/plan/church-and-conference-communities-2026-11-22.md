# Church and Conference Communities

## What will change
- Add simple, polished church and conference directories and individual community pages, with linked navigation and relevant posts.
- Show clickable church and conference affiliations on profiles; keep departments optional and remove all Station/District details from user-facing screens.
- Simplify account setup to Conference → Church → optional departments, and permanently retire Station/District records and schema references.
- Prevent duplicate church names within a conference, regardless of capitalization or surrounding spaces, and handle conflicts safely.
- Fix verified severe access issues involving private communities, account email exposure, and unauthorized role or membership changes; preserve unrelated features.

## Technical details
- Reuse the existing `churches`, `conferences`, `user_memberships`, and `posts` data, keeping church and conference records while detaching obsolete Station/District links.
- Add a database uniqueness guarantee for normalized church names per conference, after confirming there are no current duplicates.
- Remove the Station/District rows and obsolete fields/tables after all app references are removed; no church or conference records are deleted.
- Verify the new pages, setup flow, profile links, duplicate protection, and high-risk access fixes.