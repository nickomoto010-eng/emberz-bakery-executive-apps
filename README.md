# Emberz Bakery Executive Applications

Separate applicant forms for **Staffing** and **Public Relations**, feeding one shared Executive Review Dashboard.

## Applicant rules
- Roblox group: [Emberz Bakery](https://www.roblox.com/communities/655061088/Emberz-Bakery#!/about) (group ID `655061088`).
- Applicants of **any rank** may apply, provided they are group members.
- Applicants may have one active application per department.
- Applicants sign in with Roblox OAuth 2.0 before applying. Group membership and rank are read during sign-in and stored in a signed, HttpOnly, Secure session cookie.

## Vercel environment variables
Set the following for Production:
- `SUPABASE_URL`: Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase service-role key. Server-side only.
- `ROBLOX_OAUTH_CLIENT_ID`: Client ID from the Roblox OAuth application.
- `ROBLOX_OAUTH_CLIENT_SECRET`: Client secret from the Roblox OAuth application.
- `ROBLOX_SESSION_SECRET`: Random secret of at least 32 characters for signing OAuth state and sessions.

Register this exact redirect URI in the Roblox OAuth application:
`https://emberz-bakery-executive-apps.vercel.app/api/auth/roblox/callback`

Request the `openid` and `profile` scopes. Never expose the OAuth client secret or Supabase service-role key in browser code or commit them to Git.

## Reviewer permissions
- **Executive Manager (EM) and above** can open and use the shared review dashboard.
- **Managing Junior (MJ) and above** can close/reopen applications.
- Founder and Co-Founder retain the immediate acceptance override.
- Standard acceptance requires three distinct EM+ approvals.
- Reviewer actions validate the signed server-side session; they do not make a new Roblox group API request on each action.
- Sessions expire after eight hours. A fresh Roblox sign-in refreshes the verified group role.

## Routes
- Applicant portal: `/`
- Executive review: `/dashboard.html`
- Roblox OAuth start: `/api/auth/roblox/start`
- Roblox OAuth callback: `/api/auth/roblox/callback`
- Session status: `/api/auth/roblox/session`
- Review API: `/api/review`
