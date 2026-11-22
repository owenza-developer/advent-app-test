# Architecture rules

- Keep the Plus comparison as a presentation-only TanStack route with shared plan data, separate from entitlement enforcement, so planned offers cannot change existing access.
- Keep church and conference directories and detail screens in shared page components behind thin metadata-bearing route files, so community views stay consistent across the app.
- Resolve username and phone sign-in entirely on the server and return only the authenticated session tokens, so one user cannot look up another user’s email.
- Route group and organization role changes through database functions that verify the caller’s role, so client-supplied role values cannot grant privileges.